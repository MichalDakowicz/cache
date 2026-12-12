-- Workspaces: notes and docs live in a workspace; one undeletable Main.
--
-- 1. public.workspaces: name (empty allowed), is_main, position, soft delete (deleted_at). Clients
--    cannot choose is_main and cannot hard-delete: column grants allow insert (id, name, position,
--    created_at, deleted_at, deleted_contents) and update (name, position, deleted_at,
--    deleted_contents). There is no owner column
--    (one instance = one owner); the policies use cache_is_owner() like every other table.
-- 2. Exactly one Main: partial unique index, plus triggers that refuse deleting it, soft-deleting
--    it and unsetting is_main. workspace_main() makes it on demand.
-- 3. notes.workspace_id / docs.workspace_id (not null, FK). Existing rows go to Main without
--    touching updated_at, so no client sees a conflict. A BEFORE trigger fills a missing
--    workspace_id with Main (builds that do not know workspaces keep working). An insert or a move
--    into a deleted workspace follows how it was deleted: 'move' (or null) lands in Main, 'trash'
--    goes to the trash and keeps the workspace. Restoring a trashed item whose workspace was
--    deleted lands in Main.
-- 4. Deleting a workspace = setting deleted_at (+ deleted_contents 'move' | 'trash'; null counts as
--    'move'). An AFTER trigger applies it in the same transaction: move sets workspace_id to Main,
--    trash sets trashed_at (workspace_id stays, so the shared Trash can name where it came from).
--    The server stamps deleted_at, never the client's clock.
--    ai_forget (20261112130000) is recreated to fire on any update: a move into a workspace
--    deleted with 'trash' trashes the row from workspace_resolve, outside the UPDATE's SET list.
--    delete_workspace() / restore_workspace() are the RPC forms of that update. Undo clears
--    deleted_at only: items moved to Main stay in Main (the client moves them back if it wants to);
--    items trashed with it stay in the trash until restored, and then return to this workspace.
-- 5. search_all, ai_pieces and ai_index_total take an optional p_workspace (null = all). The old
--    signatures are dropped and replaced by the same names with one more defaulted parameter, so
--    named-argument calls from deployed clients and the ai function keep working.
-- 6. Realtime publication gets workspaces.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default '' check (char_length(name) <= 200),
  is_main boolean not null default false,
  position int not null default 0,
  deleted_at timestamptz,
  deleted_contents text check (deleted_contents in ('move', 'trash')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index workspaces_one_main on public.workspaces (is_main) where is_main;

create trigger set_updated_at before update on public.workspaces
  for each row execute function public.set_updated_at();

-- The Main workspace's id; creates it when there is none (a fresh instance).
create function public.workspace_main() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
begin
  select w.id into v from public.workspaces w where w.is_main;
  if v is null then
    insert into public.workspaces (name, is_main) values ('Main', true)
      on conflict (is_main) where is_main do nothing
      returning id into v;
    if v is null then
      select w.id into v from public.workspaces w where w.is_main;
    end if;
  end if;
  return v;
end $$;

-- Main can be renamed and moved in the list, never deleted or demoted.
create function public.workspaces_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.deleted_at is not null then
      new.deleted_at := now();
      new.deleted_contents := coalesce(new.deleted_contents, 'move');
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.is_main then
      raise exception 'Main cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.is_main and (not new.is_main or new.deleted_at is not null) then
    raise exception 'Main cannot be deleted' using errcode = '42501';
  end if;
  if new.is_main and not old.is_main then
    raise exception 'Main is set when it is made' using errcode = '42501';
  end if;
  if new.deleted_at is null then
    new.deleted_contents := null;
  elsif old.deleted_at is null then
    new.deleted_at := now();
    new.deleted_contents := coalesce(new.deleted_contents, 'move');
  else
    new.deleted_at := old.deleted_at;
    new.deleted_contents := old.deleted_contents;
  end if;
  return new;
end $$;

create trigger workspaces_guard before insert or update or delete on public.workspaces
  for each row execute function public.workspaces_guard();

-- What deleting a workspace does to its notes and docs, in the same transaction.
create function public.workspaces_apply_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_main uuid := public.workspace_main();
begin
  if new.deleted_contents = 'trash' then
    update public.notes set trashed_at = now() where workspace_id = new.id and trashed_at is null;
    update public.docs set trashed_at = now() where workspace_id = new.id and trashed_at is null;
  else
    -- the trash keeps naming the workspace; restoring from it lands in Main (workspace_resolve)
    update public.notes set workspace_id = v_main where workspace_id = new.id and trashed_at is null;
    update public.docs set workspace_id = v_main where workspace_id = new.id and trashed_at is null;
  end if;
  return null;
end $$;

create trigger workspaces_apply_delete after update of deleted_at on public.workspaces
  for each row
  when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.workspaces_apply_delete();

-- Notes and docs -----------------------------------------------------------------------------

alter table public.notes add column workspace_id uuid references public.workspaces (id);
alter table public.docs add column workspace_id uuid references public.workspaces (id);

select public.workspace_main();

-- Backfill without the updated_at / edited_by / trash triggers: this is bookkeeping, not an edit.
alter table public.notes disable trigger user;
alter table public.docs disable trigger user;
update public.notes set workspace_id = public.workspace_main() where workspace_id is null;
update public.docs set workspace_id = public.workspace_main() where workspace_id is null;
alter table public.notes enable trigger user;
alter table public.docs enable trigger user;

alter table public.notes alter column workspace_id set not null;
alter table public.docs alter column workspace_id set not null;
create index notes_workspace_idx on public.notes (workspace_id);
create index docs_workspace_idx on public.docs (workspace_id);

create function public.workspace_resolve() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  restoring boolean := tg_op = 'UPDATE' and old.trashed_at is not null and new.trashed_at is null;
  gone_at timestamptz;
  contents text;
begin
  new.workspace_id := coalesce(new.workspace_id, public.workspace_main());
  if tg_op = 'INSERT' or new.workspace_id is distinct from old.workspace_id or restoring then
    -- FOR SHARE conflicts with the row update that deletes the workspace: this waits for a delete
    -- under way (then sees it) or holds one off until this row is written. No deadlock with the
    -- delete trigger: it only updates rows already in the workspace and not trashed, and those
    -- never take this path while holding their own row lock.
    select w.deleted_at, w.deleted_contents into gone_at, contents
      from public.workspaces w where w.id = new.workspace_id for share;
    if gone_at is not null then
      if contents = 'trash' and not restoring then
        new.trashed_at := coalesce(new.trashed_at, now());
      else
        new.workspace_id := public.workspace_main();
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger workspace_resolve before insert or update on public.notes
  for each row execute function public.workspace_resolve();
create trigger workspace_resolve before insert or update on public.docs
  for each row execute function public.workspace_resolve();

-- Same condition as before; only the column list is gone, since `update of` ignores trigger writes.
drop trigger ai_forget on public.notes;
create trigger ai_forget after update on public.notes
  for each row
  when (old.title is distinct from new.title or old.body is distinct from new.body
        or (new.trashed_at is not null and old.trashed_at is null))
  execute function public.ai_forget_note();
drop trigger ai_forget on public.docs;
create trigger ai_forget after update on public.docs
  for each row
  when (old.title is distinct from new.title or old.body is distinct from new.body
        or (new.trashed_at is not null and old.trashed_at is null))
  execute function public.ai_forget_doc();

-- RLS, grants, realtime -----------------------------------------------------------------------

alter table public.workspaces enable row level security;
revoke all on public.workspaces from anon, public;
revoke delete, insert, update on public.workspaces from authenticated;
revoke truncate, trigger, references on public.workspaces from anon, authenticated;
grant select on public.workspaces to authenticated;
-- deleted_at on insert: a workspace deleted before its create was sent folds into one insert
grant insert (id, name, position, created_at, deleted_at, deleted_contents)
  on public.workspaces to authenticated;
grant update (name, position, deleted_at, deleted_contents) on public.workspaces to authenticated;

create policy owner_select on public.workspaces for select to authenticated
  using ((select public.cache_is_owner()));
create policy owner_insert on public.workspaces for insert to authenticated
  with check ((select public.cache_is_owner()));
create policy owner_update on public.workspaces for update to authenticated
  using ((select public.cache_is_owner()))
  with check ((select public.cache_is_owner()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'workspaces'
  ) then
    alter publication supabase_realtime add table public.workspaces;
  end if;
end $$;

-- Deleting and restoring ------------------------------------------------------------------------
-- security invoker: the caller's RLS and column grants decide; the triggers above do the rest.

create function public.delete_workspace(ws uuid, contents text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  w public.workspaces;
begin
  if contents is null or contents not in ('move', 'trash') then
    raise exception 'contents must be move or trash' using errcode = '22023';
  end if;
  select * into w from public.workspaces where id = ws;
  if not found then
    raise exception 'no such workspace' using errcode = 'P0002';
  end if;
  if w.is_main then
    raise exception 'Main cannot be deleted' using errcode = '42501';
  end if;
  if w.deleted_at is not null then
    return;
  end if;
  update public.workspaces set deleted_at = now(), deleted_contents = contents where id = ws;
end $$;

create function public.restore_workspace(ws uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.workspaces set deleted_at = null where id = ws and deleted_at is not null;
end $$;

-- Scope for search and AI ------------------------------------------------------------------------
-- Same functions as 20261112220000_ai_keep_out.sql, plus p_workspace (null = every workspace).

drop function public.search_all(text, int, extensions.vector);
drop function public.ai_pieces(text, extensions.vector, int, text, uuid);
drop function public.ai_index_total();

create function public.ai_index_total(p_workspace uuid default null) returns int
language sql stable security invoker set search_path = public
as $$
  select (select count(*) from public.notes n where n.trashed_at is null and not n.ai_excluded
            and (p_workspace is null or n.workspace_id = p_workspace))::int
       + (select count(*) from public.docs d where d.trashed_at is null and not d.ai_excluded
            and (p_workspace is null or d.workspace_id = p_workspace))::int;
$$;

create function public.ai_pieces(
  q text,
  qvec extensions.vector(768) default null,
  lim int default 8,
  prefer_kind text default null,
  prefer_id uuid default null,
  p_workspace uuid default null
)
returns table (kind text, id uuid, title text, heading text, content text, chunk int, score float)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with query as (
    select case when btrim(q) = '' then null else to_tsquery('simple', q) end as tsq
  ),
  live as not materialized (
    select 'note'::text as kind, n.id, n.title from public.notes n
     where n.trashed_at is null and not n.ai_excluded
       and (p_workspace is null or n.workspace_id = p_workspace)
    union all
    select 'doc'::text, d.id, d.title from public.docs d
     where d.trashed_at is null and not d.ai_excluded
       and (p_workspace is null or d.workspace_id = p_workspace)
  ),
  pc as (
    select l.kind, l.id, l.title, e.heading, e.content, e.chunk, e.embedding,
           to_tsvector('simple', l.title || ' ' || e.heading || ' ' || e.content) as fts
      from public.embeddings e
      join live l
        on l.id = coalesce(e.note_id, e.doc_id)
       and l.kind = case when e.note_id is not null then 'note' else 'doc' end
     where e.model = (select a.search_model from public.ai_settings a)
  ),
  words as (
    select p.kind, p.id, p.chunk,
           row_number() over (order by ts_rank_cd(p.fts, query.tsq) desc, p.id, p.chunk) as pos
      from pc p, query
     where query.tsq is not null and p.fts @@ query.tsq
     order by pos
     limit 50
  ),
  meaning as (
    select p.kind, p.id, p.chunk,
           row_number() over (order by p.embedding <=> qvec, p.id, p.chunk) as pos
      from pc p
     where qvec is not null and (p.embedding <=> qvec) < 0.68
     order by pos
     limit 50
  ),
  fused as (
    select coalesce(w.kind, m.kind) as kind, coalesce(w.id, m.id) as id,
           coalesce(w.chunk, m.chunk) as chunk,
           coalesce(1.0 / (60 + w.pos), 0) + coalesce(1.0 / (60 + m.pos), 0) as score
      from words w
      full join meaning m on m.kind = w.kind and m.id = w.id and m.chunk = w.chunk
  ),
  picked as (
    select p.kind, p.id, p.title, p.heading, p.content, p.chunk,
           coalesce(f.score, 0)::float as score,
           coalesce(p.kind = prefer_kind and p.id = prefer_id, false) as preferred
      from pc p
      left join fused f on f.kind = p.kind and f.id = p.id and f.chunk = p.chunk
     where f.kind is not null or (p.kind = prefer_kind and p.id = prefer_id)
  )
  select x.kind, x.id, x.title, x.heading, x.content, x.chunk, x.score
    from picked x
   order by x.preferred desc, x.score desc, x.id, x.chunk
   limit least(greatest(lim, 0), 24);
$$;

create function public.search_all(
  q text,
  lim int default 20,
  qvec extensions.vector(768) default null,
  p_workspace uuid default null
)
returns table (
  kind text,
  id uuid,
  title text,
  snippet text,
  updated_at timestamptz,
  pinned boolean,
  tags text[],
  rank real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with query as (
    select case when btrim(q) = '' then null else to_tsquery('simple', q) end as tsq
  ),
  src as not materialized (
    select 'note'::text as kind, n.id, n.title, n.body, n.updated_at, n.pinned, n.fts, n.ai_excluded
      from public.notes n
     where n.trashed_at is null and (p_workspace is null or n.workspace_id = p_workspace)
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at, false, d.fts, d.ai_excluded
      from public.docs d
     where d.trashed_at is null and (p_workspace is null or d.workspace_id = p_workspace)
  ),
  words as (
    select s.kind, s.id,
           row_number() over (
             order by ts_rank_cd(s.fts, query.tsq) desc, s.updated_at desc, s.id) as pos
      from src s, query
     where query.tsq is not null and s.fts @@ query.tsq
     order by pos
     limit 50
  ),
  pieces as (
    select case when e.note_id is not null then 'note' else 'doc' end as kind,
           coalesce(e.note_id, e.doc_id) as id,
           e.content,
           e.embedding <=> qvec as dist
      from public.embeddings e
     where qvec is not null
       and e.model = (select a.search_model from public.ai_settings a)
       and (e.embedding <=> qvec) < 0.68
  ),
  closest as (
    select distinct on (p.kind, p.id) p.kind, p.id, p.content, p.dist
      from pieces p
     where exists (select 1 from src s where s.kind = p.kind and s.id = p.id and not s.ai_excluded)
     order by p.kind, p.id, p.dist
  ),
  meaning as (
    select c.kind, c.id, c.content, row_number() over (order by c.dist, c.id) as pos
      from closest c
     order by pos
     limit 50
  ),
  fused as (
    select coalesce(w.kind, m.kind) as kind, coalesce(w.id, m.id) as id,
           (coalesce(1.0 / (60 + w.pos), 0) + coalesce(1.0 / (60 + m.pos), 0))::real as score,
           w.pos is not null as by_words,
           m.content as best
      from words w
      full join meaning m on m.kind = w.kind and m.id = w.id
  ),
  best as (
    select f.kind, f.id, f.score, f.by_words, f.best,
           s.title, s.body, s.updated_at, s.pinned
      from fused f
      join src s on s.kind = f.kind and s.id = f.id
     order by f.score desc, s.updated_at desc, f.id
     limit least(greatest(lim, 0), 50)
  )
  select b.kind, b.id, b.title,
         case
           when b.by_words then ts_headline(
             'simple', b.body, query.tsq,
             'StartSel=' || chr(57344) || ', StopSel=' || chr(57345)
               || ', MaxFragments=1, MinWords=8, MaxWords=18, ShortWord=0')
           else array_to_string(
             (regexp_split_to_array(
                btrim(translate(coalesce(b.best, ''), chr(57344) || chr(57345), '')), '\s+'))[1:18],
             ' ')
         end as snippet,
         b.updated_at, b.pinned,
         case b.kind
           when 'note' then array(
             select t.name from public.note_tags nt
               join public.tags t on t.id = nt.tag_id
              where nt.note_id = b.id order by t.name)
           else array(
             select t.name from public.doc_tags dt
               join public.tags t on t.id = dt.tag_id
              where dt.doc_id = b.id order by t.name)
         end as tags,
         b.score as rank
    from best b, query
   order by b.score desc, b.updated_at desc, b.id;
$$;

revoke execute on function public.workspace_main() from anon, authenticated, public;
revoke execute on function public.workspaces_guard() from anon, authenticated, public;
revoke execute on function public.workspaces_apply_delete() from anon, authenticated, public;
revoke execute on function public.workspace_resolve() from anon, authenticated, public;
revoke execute on function public.delete_workspace(uuid, text) from anon, public;
revoke execute on function public.restore_workspace(uuid) from anon, public;
revoke execute on function public.search_all(text, int, extensions.vector, uuid) from anon, public;
revoke execute on function public.ai_pieces(text, extensions.vector, int, text, uuid, uuid) from anon, public;
revoke execute on function public.ai_index_total(uuid) from anon, public;
grant execute on function public.delete_workspace(uuid, text) to authenticated;
grant execute on function public.restore_workspace(uuid) to authenticated;
grant execute on function public.search_all(text, int, extensions.vector, uuid) to authenticated;
grant execute on function public.ai_pieces(text, extensions.vector, int, text, uuid, uuid) to authenticated;
grant execute on function public.ai_index_total(uuid) to authenticated;

notify pgrst, 'reload schema';
