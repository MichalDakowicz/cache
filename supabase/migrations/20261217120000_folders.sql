-- Folders: notes and docs can sit in a folder inside their workspace; folders nest to any depth.
--
-- 1. public.folders: workspace_id, parent_id (null = top of the workspace), name (empty allowed),
--    soft delete (deleted_at + deleted_contents) like workspaces. No owner column (one instance =
--    one owner); the policies use cache_is_owner() like every other table. Clients cannot
--    hard-delete and cannot change a folder's workspace: column grants allow insert (id,
--    workspace_id, parent_id, name, created_at, deleted_at, deleted_contents) and update
--    (parent_id, name, deleted_at, deleted_contents). The server stamps deleted_at.
-- 2. A parent sits in the same workspace (composite foreign key on (parent_id, workspace_id)) and
--    never forms a cycle, deleted folders included (folders_guard). An insert, a move or an
--    undelete under a deleted parent lands under its nearest live ancestor (or the top), so an
--    offline queue never gets stuck. An insert names its workspace through its parent; an insert
--    into a deleted workspace follows how it was deleted: 'move' lands in Main, 'trash' arrives
--    deleted. folders_settle, after each outer folder statement, moves a folder it left live under a
--    deleted one to its nearest live ancestor (bulk inserts); workspace restores do the same. A folder never comes
--    back to life inside a deleted workspace: such an undo succeeds but leaves it deleted, joined to
--    the workspace's delete (its deleted_at, 'trash'), so restoring the workspace brings it back.
--    A caller who is not the owner is refused before anything about folders is looked at.
--    folders_lock: one advisory lock, taken before any row lock by every folder, workspace, note
--    and doc write or delete (exclusive for folders and workspaces, shared for notes and docs), orders all
--    placements, re-parents, deletes and restores; it replaces workspace_resolve's FOR SHARE.
-- 3. notes.folder_id / docs.folder_id (nullable FK). Existing rows keep null: no data moves.
--    workspace_resolve() is recreated to place an item:
--    - a folder names its workspace: setting folder_id moves the item into that folder's workspace;
--    - a move by workspace_id alone (what builds without folders send) leaves the folder behind:
--      folder_id becomes null unless the folder is in the new workspace;
--    - a live item's folder is always in its workspace and never deleted. An insert or move into a
--      deleted folder follows how it was deleted: 'move' walks up to the nearest live ancestor
--      (else the workspace top), 'trash' trashes the item and keeps naming the folder;
--    - Restore from the trash goes back to the folder, else its nearest live ancestor, wherever
--      it now is (a workspace deleted with 'move' takes its folders to Main); else the top of the
--      saved workspace; when that workspace is gone, the top of Main.
--    A trashed item may name a folder that has since moved (with a deleted workspace) or been
--    deleted: the Trash names where it was, and Restore resolves it as above.
-- 4. Deleting a folder = setting deleted_at (+ deleted_contents 'move' | 'trash'; null = 'move').
--    An AFTER trigger applies it in the same transaction: 'move' puts its live subfolders and its
--    items (archived included, trash excluded) one level up; 'trash' trashes its items and deletes
--    its live subfolders with 'trash' too (the whole tree in one statement, same deleted_at). Undo
--    (deleted_at back to null) brings back the subfolders deleted with it; items stay where the
--    delete put them (the trash keeps naming the folder, so Restore returns them).
--    delete_folder() / restore_folder() are the RPC forms of that update.
-- 5. Deleting a workspace: 'move' moves all its folders to Main with their items (the tree is
--    kept); 'trash' deletes its live folders with 'trash'. restore_workspace brings back the folders
--    deleted with it (same deleted_at).
-- 6. search_all, ai_pieces and ai_index_total take an optional p_folder (null = no folder scope),
--    which includes every folder below it. Same replace-with-one-more-defaulted-parameter as the
--    workspaces migration, so named-argument calls from deployed clients keep working.
-- 7. Realtime publication gets folders.
-- 8. Images (20261216100000) stay as they are: a move, a trash or a restore never writes a body, so
--    images_follow_body does not run for a cascade, and an image follows its note or doc by its
--    parent. purge_trash is recreated to take folders_lock's lock before it locks image rows.

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  parent_id uuid,
  name text not null default '' check (char_length(name) <= 200),
  deleted_at timestamptz,
  deleted_contents text check (deleted_contents in ('move', 'trash')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  check (parent_id is distinct from id),
  foreign key (parent_id, workspace_id) references public.folders (id, workspace_id)
);
create index folders_workspace_idx on public.folders (workspace_id);
create index folders_parent_idx on public.folders (parent_id, workspace_id);

create trigger set_updated_at before update on public.folders
  for each row execute function public.set_updated_at();

-- One lock order for every write that places, moves, deletes or restores: an advisory lock taken
-- before any row is locked (statement triggers fire before the first row). Folder and workspace
-- writes take it exclusively, note and doc writes shared. So a delete, a re-parent or an undelete
-- never interleaves with another one or with an item being placed, and no writer waits for a row
-- while holding a lock another writer needs first.
create function public.folders_lock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name in ('notes', 'docs') then
    perform pg_advisory_xact_lock_shared(hashtext('public.folders'));
  else
    perform pg_advisory_xact_lock(hashtext('public.folders'));
  end if;
  return null;
end $$;

create trigger folders_lock before insert or update on public.folders
  for each statement execute function public.folders_lock();
create trigger folders_lock before update on public.workspaces
  for each statement execute function public.folders_lock();
-- deletes too: a note's hard delete sets docs.from_note_id to null, a docs update inside it
create trigger folders_lock before insert or update or delete on public.notes
  for each statement execute function public.folders_lock();
create trigger folders_lock before insert or update or delete on public.docs
  for each statement execute function public.folders_lock();

-- The nearest live folder at or above f (null = the workspace top).
create function public.folder_live(f uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  with recursive up as (
    select x.id, x.parent_id, x.deleted_at from public.folders x where x.id = f
    union
    select p.id, p.parent_id, p.deleted_at
      from public.folders p join up on p.id = up.parent_id
     where up.deleted_at is not null
  )
  select up.id from up where up.deleted_at is null limit 1;
$$;

-- f and every folder below it (search scope, and what a delete with 'trash' reaches).
create function public.folder_tree(f uuid) returns setof uuid
language sql stable security invoker set search_path = '' as $$
  with recursive down as (
    select x.id from public.folders x where x.id = f
    union
    select c.id from public.folders c join down on c.parent_id = down.id
  )
  select down.id from down;
$$;

create function public.folders_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  -- a write made by the triggers below (a delete, move or restore applied to a whole tree at once)
  cascaded boolean := pg_trigger_depth() > 1;
  gone_at timestamptz;
  contents text;
begin
  -- definer: someone who is not the owner learns nothing (RLS would refuse the row only later)
  if current_setting('role', true) in ('anon', 'authenticated') and not public.cache_is_owner() then
    raise exception 'not the owner' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.parent_id is not null then
      new.workspace_id := coalesce(
        (select f.workspace_id from public.folders f where f.id = new.parent_id), new.workspace_id);
    end if;
    new.workspace_id := coalesce(new.workspace_id, public.workspace_main());
    select w.deleted_at, w.deleted_contents into gone_at, contents
      from public.workspaces w where w.id = new.workspace_id;
    if gone_at is not null then
      if contents = 'trash' then
        new.deleted_at := now();
        new.deleted_contents := 'trash';
      else
        new.workspace_id := public.workspace_main();
        -- the workspace's folders went to Main with it; a parent left elsewhere is dropped
        if not exists (select 1 from public.folders f
                        where f.id = new.parent_id and f.workspace_id = new.workspace_id) then
          new.parent_id := null;
        end if;
      end if;
    end if;
    if new.deleted_at is not null then
      new.deleted_at := now();
      new.deleted_contents := coalesce(new.deleted_contents, 'move');
    end if;
  else
    if new.deleted_at is null then
      new.deleted_contents := null;
    elsif old.deleted_at is null then
      new.deleted_at := now();
      new.deleted_contents := coalesce(new.deleted_contents, 'move');
    elsif not cascaded then
      -- a client cannot move a delete's time; folders_apply_rejoin below can
      new.deleted_at := old.deleted_at;
      new.deleted_contents := old.deleted_contents;
    end if;
    -- never back to life inside a deleted workspace. The undo is kept, not dropped: the folder
    -- joins the workspace's delete (its time, 'trash'), so restoring the workspace brings it back
    if old.deleted_at is not null and new.deleted_at is null then
      select w.deleted_at into gone_at from public.workspaces w
       where w.id = new.workspace_id and w.deleted_at is not null;
      if found then
        new.deleted_at := gone_at;
        new.deleted_contents := 'trash';
      end if;
    end if;
  end if;

  if not cascaded and new.parent_id is not null
     and (tg_op = 'INSERT' or new.parent_id is distinct from old.parent_id
          or (old.deleted_at is not null and new.deleted_at is null))
     -- an unknown parent is left for the foreign key to refuse
     and exists (select 1 from public.folders f where f.id = new.parent_id) then
    if new.deleted_at is null then
      new.parent_id := public.folder_live(new.parent_id);
    end if;
    -- deleted folders too: a cycle among them would trap whatever Restore walks up from
    if exists (
      with recursive up(id) as (
        select new.parent_id
        union
        select f.parent_id from public.folders f join up on f.id = up.id where f.parent_id is not null
      )
      select 1 from up where up.id = new.id
    ) then
      raise exception 'a folder cannot go inside itself' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger folders_guard before insert or update on public.folders
  for each row execute function public.folders_guard();

-- What deleting a folder does to its contents, in the same transaction. A delete with 'trash'
-- reaches the whole tree in one statement each (no trigger recursion, so any depth).
create function public.folders_apply_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  live_parent uuid;
begin
  -- a folder deleted by a cascade (its parent's or its workspace's) was handled by that cascade
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  if new.deleted_contents = 'trash' then
    update public.folders set deleted_at = now(), deleted_contents = 'trash'
     where id in (select public.folder_tree(new.id)) and deleted_at is null;
    update public.notes set trashed_at = now()
     where folder_id in (select public.folder_tree(new.id)) and trashed_at is null;
    update public.docs set trashed_at = now()
     where folder_id in (select public.folder_tree(new.id)) and trashed_at is null;
  else
    -- The same statement can delete the parent too.
    live_parent := public.folder_live(new.parent_id);
    update public.folders set parent_id = live_parent where parent_id = new.id and deleted_at is null;
    update public.notes set folder_id = live_parent where folder_id = new.id and trashed_at is null;
    update public.docs set folder_id = live_parent where folder_id = new.id and trashed_at is null;
  end if;
  return null;
end $$;

create trigger folders_apply_delete after update of deleted_at on public.folders
  for each row
  when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.folders_apply_delete();

-- An undo kept for later (folders_guard): the subfolders deleted with it join the workspace's
-- delete too, so they come back with it.
create function public.folders_apply_rejoin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with recursive down as (
    select new.id as id
    union
    select c.id from public.folders c join down on c.parent_id = down.id
     where c.deleted_at = old.deleted_at and c.deleted_contents = 'trash'
  )
  update public.folders set deleted_at = new.deleted_at, deleted_contents = 'trash'
   where id in (select id from down) and id <> new.id;
  return null;
end $$;

create trigger folders_apply_rejoin after update of deleted_at on public.folders
  for each row
  when (old.deleted_at is not null and new.deleted_at is not null and old.deleted_at <> new.deleted_at)
  execute function public.folders_apply_rejoin();

-- After a folder statement from outside (not one a trigger below runs as part of a delete or
-- restore): no folder it wrote stays live under a deleted one. Covers what folders_guard cannot see
-- row by row, such as a bulk insert whose deleted parent comes later in the same statement. Each
-- such folder moves to its nearest live ancestor (or the top), like a single insert or move would.
-- Running only at the outer level means it never cuts into a cascade still under way (two folders
-- trashed in one statement), and its own update does not run it again.
create function public.folders_settle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  update public.folders c set parent_id = public.folder_live(c.parent_id)
    from public.folders p
   where c.id in (select w.id from changed w)
     and p.id = c.parent_id and c.deleted_at is null and p.deleted_at is not null;
  return null;
end $$;

create trigger folders_settle_insert after insert on public.folders
  referencing new table as changed
  for each statement execute function public.folders_settle();
create trigger folders_settle_update after update on public.folders
  referencing new table as changed
  for each statement execute function public.folders_settle();

-- Undo: the subfolders deleted with it (same transaction, same deleted_at) come back too, in one
-- statement; folders_guard leaves their parents as they are, since those come back with them.
create function public.folders_apply_restore() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  with recursive down as (
    select new.id as id
    union
    select c.id from public.folders c join down on c.parent_id = down.id
     where c.deleted_at = old.deleted_at and c.deleted_contents = 'trash'
  )
  update public.folders set deleted_at = null where id in (select id from down) and id <> new.id;
  return null;
end $$;

create trigger folders_apply_restore after update of deleted_at on public.folders
  for each row
  when (old.deleted_at is not null and new.deleted_at is null and old.deleted_contents = 'trash')
  execute function public.folders_apply_restore();

-- Workspaces: their folders follow their items ---------------------------------------------------

create or replace function public.workspaces_apply_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_main uuid := public.workspace_main();
begin
  if new.deleted_contents = 'trash' then
    update public.notes set trashed_at = now() where workspace_id = new.id and trashed_at is null;
    update public.docs set trashed_at = now() where workspace_id = new.id and trashed_at is null;
    update public.folders set deleted_at = now(), deleted_contents = 'trash'
     where workspace_id = new.id and deleted_at is null;
  else
    -- folders first (all of them, so every parent moves with its children), then the items, which
    -- keep their folder since it is now in Main too
    update public.folders set workspace_id = v_main where workspace_id = new.id;
    -- the trash keeps naming the workspace; restoring from it lands in Main (workspace_resolve)
    update public.notes set workspace_id = v_main where workspace_id = new.id and trashed_at is null;
    update public.docs set workspace_id = v_main where workspace_id = new.id and trashed_at is null;
  end if;
  return null;
end $$;

-- Undo of a delete with 'trash': its folders come back in one statement, tree as it was.
create function public.workspaces_apply_restore() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  back uuid[];
begin
  with r as (
    update public.folders set deleted_at = null
     where workspace_id = new.id and deleted_at = old.deleted_at and deleted_contents = 'trash'
    returning id
  )
  select array_agg(r.id) into back from r;
  -- one that was moved (offline) under a folder deleted before the workspace goes to the nearest
  -- live ancestor; inside the set, parents come back with their children
  update public.folders c set parent_id = public.folder_live(c.parent_id)
    from public.folders p
   where c.id = any(back) and p.id = c.parent_id and p.deleted_at is not null;
  return null;
end $$;

create trigger workspaces_apply_restore after update of deleted_at on public.workspaces
  for each row
  when (old.deleted_at is not null and new.deleted_at is null and old.deleted_contents = 'trash')
  execute function public.workspaces_apply_restore();

-- Notes and docs -------------------------------------------------------------------------------

alter table public.notes add column folder_id uuid references public.folders (id);
alter table public.docs add column folder_id uuid references public.folders (id);
create index notes_folder_idx on public.notes (folder_id);
create index docs_folder_idx on public.docs (folder_id);

-- Replaces the FOR SHARE row locks of 20261119100000: folders_lock orders every writer first.
create or replace function public.workspace_resolve() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  restoring boolean := tg_op = 'UPDATE' and old.trashed_at is not null and new.trashed_at is null;
  moved boolean;
  gone_at timestamptz;
  contents text;
  fw uuid;
  up uuid;
  seen uuid[] := '{}';
begin
  if restoring and new.folder_id is not null then
    -- the saved folder or its nearest live ancestor, wherever it is now (a workspace deleted with
    -- 'move' took its folders to Main); none left: the top of the saved workspace
    up := public.folder_live(new.folder_id);
    new.folder_id := up;
    if up is not null then
      select f.workspace_id into new.workspace_id from public.folders f where f.id = up;
    end if;
  elsif new.folder_id is not null and (tg_op = 'INSERT' or new.folder_id is distinct from old.folder_id) then
    -- a folder names its workspace; an unknown folder is left for the foreign key to refuse
    select f.workspace_id into fw from public.folders f where f.id = new.folder_id;
    if found then
      new.workspace_id := fw;
    end if;
  end if;
  new.workspace_id := coalesce(new.workspace_id, public.workspace_main());
  moved := tg_op = 'INSERT' or new.workspace_id is distinct from old.workspace_id
           or new.folder_id is distinct from old.folder_id;
  if moved or restoring then
    select w.deleted_at, w.deleted_contents into gone_at, contents
      from public.workspaces w where w.id = new.workspace_id;
    if gone_at is not null then
      if contents = 'trash' and not restoring then
        new.trashed_at := coalesce(new.trashed_at, now());
      else
        new.workspace_id := public.workspace_main();
      end if;
    end if;
  end if;

  if new.folder_id is not null and (moved or restoring) then
    select f.workspace_id into fw from public.folders f where f.id = new.folder_id;
    if found and fw is distinct from new.workspace_id then
      -- moved by workspace alone, or sent to Main: the folder stays behind
      -- (a trashed item keeps naming it, so the Trash can say where it was)
      if new.trashed_at is null then
        new.folder_id := null;
      end if;
    elsif found and new.trashed_at is null then
      -- into a deleted folder: 'move' walks up, 'trash' trashes the item and keeps naming the folder
      loop
        select f.deleted_at, f.deleted_contents, f.parent_id into gone_at, contents, up
          from public.folders f where f.id = new.folder_id;
        exit when gone_at is null;
        -- a cycle (never made by folders_guard, so only corrupt data) ends at the workspace top
        if new.folder_id = any(seen) then
          new.folder_id := null;
          exit;
        end if;
        seen := seen || new.folder_id;
        if contents = 'trash' and not restoring then
          new.trashed_at := now();
          exit;
        end if;
        new.folder_id := up;
        exit when up is null;
      end loop;
    end if;
  end if;
  return new;
end $$;

-- Purge ------------------------------------------------------------------------------------------
-- Same as 20261216100000_images.sql, plus the lock up front: it writes image rows before it deletes
-- notes and docs, and folders_lock must come before any row lock, as for every other writer.

create or replace function public.purge_trash() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_notes integer;
  v_docs integer;
  v_vault integer;
  v_projects integer;
  v_files integer;
begin
  if not (select public.cache_is_owner()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock_shared(hashtext('public.folders'));
  update public.images set note_id = null, doc_id = null
   where gone_at is null and missing_since < now() - interval '30 days';
  with gone as (
    delete from public.notes where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_notes from gone;
  with gone as (
    delete from public.docs where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_docs from gone;
  with gone as (
    delete from public.vault_items where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_vault from gone;
  with gone as (
    delete from public.env_projects where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_projects from gone;
  with gone as (
    delete from public.env_files where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_files from gone;
  return v_notes + v_docs + v_vault + v_projects + v_files;
end $$;

-- RLS, grants, realtime -----------------------------------------------------------------------

alter table public.folders enable row level security;
revoke all on public.folders from anon, public;
revoke delete, insert, update on public.folders from authenticated;
revoke truncate, trigger, references on public.folders from anon, authenticated;
grant select on public.folders to authenticated;
-- deleted_at on insert: a folder deleted before its create was sent folds into one insert
grant insert (id, workspace_id, parent_id, name, created_at, deleted_at, deleted_contents)
  on public.folders to authenticated;
grant update (parent_id, name, deleted_at, deleted_contents) on public.folders to authenticated;

create policy owner_select on public.folders for select to authenticated
  using ((select public.cache_is_owner()));
create policy owner_insert on public.folders for insert to authenticated
  with check ((select public.cache_is_owner()));
create policy owner_update on public.folders for update to authenticated
  using ((select public.cache_is_owner()))
  with check ((select public.cache_is_owner()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'folders'
  ) then
    alter publication supabase_realtime add table public.folders;
  end if;
end $$;

-- Deleting and restoring ------------------------------------------------------------------------
-- security invoker: the caller's RLS and column grants decide; the triggers above do the rest.

create function public.delete_folder(folder uuid, contents text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  f public.folders;
begin
  if contents is null or contents not in ('move', 'trash') then
    raise exception 'contents must be move or trash' using errcode = '22023';
  end if;
  select * into f from public.folders where id = folder;
  if not found then
    raise exception 'no such folder' using errcode = 'P0002';
  end if;
  if f.deleted_at is not null then
    return;
  end if;
  update public.folders set deleted_at = now(), deleted_contents = contents where id = folder;
end $$;

create function public.restore_folder(folder uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.folders set deleted_at = null where id = folder and deleted_at is not null;
end $$;

-- Scope for search and AI ------------------------------------------------------------------------
-- ai_pieces and ai_index_total as in 20261119100000_workspaces.sql and search_all as in
-- 20261216100000_images.sql (snippets read image lines as captions), plus p_folder (null = no
-- folder scope).

drop function public.search_all(text, int, extensions.vector, uuid);
drop function public.ai_pieces(text, extensions.vector, int, text, uuid, uuid);
drop function public.ai_index_total(uuid);

create function public.ai_index_total(p_workspace uuid default null, p_folder uuid default null)
returns int
language sql stable security invoker set search_path = public
as $$
  select (select count(*) from public.notes n where n.trashed_at is null and not n.ai_excluded
            and (p_workspace is null or n.workspace_id = p_workspace)
            and (p_folder is null or n.folder_id in (select public.folder_tree(p_folder))))::int
       + (select count(*) from public.docs d where d.trashed_at is null and not d.ai_excluded
            and (p_workspace is null or d.workspace_id = p_workspace)
            and (p_folder is null or d.folder_id in (select public.folder_tree(p_folder))))::int;
$$;

create function public.ai_pieces(
  q text,
  qvec extensions.vector(768) default null,
  lim int default 8,
  prefer_kind text default null,
  prefer_id uuid default null,
  p_workspace uuid default null,
  p_folder uuid default null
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
  scope as materialized (
    select t as id from public.folder_tree(p_folder) t
  ),
  live as not materialized (
    select 'note'::text as kind, n.id, n.title from public.notes n
     where n.trashed_at is null and not n.ai_excluded
       and (p_workspace is null or n.workspace_id = p_workspace)
       and (p_folder is null or n.folder_id in (select s.id from scope s))
    union all
    select 'doc'::text, d.id, d.title from public.docs d
     where d.trashed_at is null and not d.ai_excluded
       and (p_workspace is null or d.workspace_id = p_workspace)
       and (p_folder is null or d.folder_id in (select s.id from scope s))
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
  p_workspace uuid default null,
  p_folder uuid default null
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
  scope as materialized (
    select t as id from public.folder_tree(p_folder) t
  ),
  src as not materialized (
    select 'note'::text as kind, n.id, n.title, n.body, n.updated_at, n.pinned, n.fts, n.ai_excluded
      from public.notes n
     where n.trashed_at is null and (p_workspace is null or n.workspace_id = p_workspace)
       and (p_folder is null or n.folder_id in (select s.id from scope s))
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at, false, d.fts, d.ai_excluded
      from public.docs d
     where d.trashed_at is null and (p_workspace is null or d.workspace_id = p_workspace)
       and (p_folder is null or d.folder_id in (select s.id from scope s))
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
             'simple', public.image_captions(b.body), query.tsq,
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

revoke execute on function public.folder_live(uuid) from anon, authenticated, public;
revoke execute on function public.folders_lock() from anon, authenticated, public;
revoke execute on function public.folders_settle() from anon, authenticated, public;
revoke execute on function public.folders_apply_rejoin() from anon, authenticated, public;
revoke execute on function public.folders_guard() from anon, authenticated, public;
revoke execute on function public.folders_apply_delete() from anon, authenticated, public;
revoke execute on function public.folders_apply_restore() from anon, authenticated, public;
revoke execute on function public.workspaces_apply_restore() from anon, authenticated, public;
revoke execute on function public.folder_tree(uuid) from anon, public;
revoke execute on function public.delete_folder(uuid, text) from anon, public;
revoke execute on function public.restore_folder(uuid) from anon, public;
revoke execute on function public.search_all(text, int, extensions.vector, uuid, uuid) from anon, public;
revoke execute on function public.ai_pieces(text, extensions.vector, int, text, uuid, uuid, uuid) from anon, public;
revoke execute on function public.ai_index_total(uuid, uuid) from anon, public;
grant execute on function public.folder_tree(uuid) to authenticated;
grant execute on function public.delete_folder(uuid, text) to authenticated;
grant execute on function public.restore_folder(uuid) to authenticated;
grant execute on function public.search_all(text, int, extensions.vector, uuid, uuid) to authenticated;
grant execute on function public.ai_pieces(text, extensions.vector, int, text, uuid, uuid, uuid) to authenticated;
grant execute on function public.ai_index_total(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
