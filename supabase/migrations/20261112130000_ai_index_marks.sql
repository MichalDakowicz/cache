-- AI index, part 2: freshness lives in a mark per row, not in the pieces.
--
-- A note or doc is fresh when it has a mark for the current search model with no failures. A row
-- whose text yields no pieces (decided in the edge function, never here) still gets a mark, so it
-- is not "stale forever". Triggers drop a row's pieces and mark the moment its text changes or it
-- is trashed, so search never shows a snippet of text that is gone and ai_state needs no hashing.
-- Every function is security invoker: the caller's RLS applies.

-- Marks ---------------------------------------------------------------------------------------

create table public.ai_marks (
  id uuid primary key default gen_random_uuid(),
  note_id uuid references public.notes (id) on delete cascade,
  doc_id uuid references public.docs (id) on delete cascade,
  content_hash text not null,
  model text not null,
  failures int not null default 0 check (failures >= 0),
  failed_at timestamptz,
  check ((note_id is null) <> (doc_id is null)),
  unique nulls not distinct (note_id, doc_id)
);
create index ai_marks_doc_idx on public.ai_marks (doc_id);

alter table public.ai_marks enable row level security;
create policy owner_all on public.ai_marks for all to authenticated
  using ((select public.cache_is_owner()))
  with check ((select public.cache_is_owner()));
revoke all on public.ai_marks from anon, public;
grant select, insert, update, delete on public.ai_marks to authenticated;

create index embeddings_note_idx on public.embeddings (note_id);
create index embeddings_doc_idx on public.embeddings (doc_id);

-- Existing pieces: a row whose pieces match its current text and the current search model gets its
-- mark, so nothing is embedded twice. Pieces in any other state (old text, another model, trashed
-- rows) are removed; those rows re-index on the next catch-up. Rows with no pieces get their mark
-- from that catch-up too, because only the edge function knows whether there is anything to embed.

insert into public.ai_marks (note_id, content_hash, model)
select n.id, x.h, a.search_model
  from public.notes n
  cross join public.ai_settings a
  cross join lateral (select public.ai_source_hash(n.title, n.body) as h) x
 where n.trashed_at is null
   and exists (select 1 from public.embeddings e
                where e.note_id = n.id and e.content_hash = x.h and e.model = a.search_model);

insert into public.ai_marks (doc_id, content_hash, model)
select d.id, x.h, a.search_model
  from public.docs d
  cross join public.ai_settings a
  cross join lateral (select public.ai_source_hash(d.title, d.body) as h) x
 where d.trashed_at is null
   and exists (select 1 from public.embeddings e
                where e.doc_id = d.id and e.content_hash = x.h and e.model = a.search_model);

delete from public.embeddings e
 where not exists (select 1 from public.ai_marks m
                    where m.content_hash = e.content_hash and m.model = e.model
                      and (m.note_id = e.note_id or m.doc_id = e.doc_id));

-- Triggers --------------------------------------------------------------------------------------

create function public.ai_forget_note() returns trigger
language plpgsql security invoker set search_path = public
as $$
begin
  delete from public.embeddings e where e.note_id = new.id;
  delete from public.ai_marks m where m.note_id = new.id;
  return null;
end $$;

create function public.ai_forget_doc() returns trigger
language plpgsql security invoker set search_path = public
as $$
begin
  delete from public.embeddings e where e.doc_id = new.id;
  delete from public.ai_marks m where m.doc_id = new.id;
  return null;
end $$;

create trigger ai_forget after update of title, body, trashed_at on public.notes
  for each row
  when (old.title is distinct from new.title or old.body is distinct from new.body
        or (new.trashed_at is not null and old.trashed_at is null))
  execute function public.ai_forget_note();

create trigger ai_forget after update of title, body, trashed_at on public.docs
  for each row
  when (old.title is distinct from new.title or old.body is distinct from new.body
        or (new.trashed_at is not null and old.trashed_at is null))
  execute function public.ai_forget_doc();

-- State -----------------------------------------------------------------------------------------

drop function public.ai_stale(int);
drop function public.ai_index_counts();
drop function public.ai_state(text, uuid);

-- Every non-trashed note and doc, fresh when it has a mark for the current search model with no
-- failures. failures is that count (0 without a mark or after a model change).
create function public.ai_state(p_kind text default null, p_id uuid default null)
returns table (kind text, id uuid, fresh boolean, failures int, updated_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  with cfg as (select a.search_model from public.ai_settings a)
  select 'note'::text, n.id, coalesce(m.failures = 0, false), coalesce(m.failures, 0), n.updated_at
    from public.notes n
   cross join cfg
    left join public.ai_marks m on m.note_id = n.id and m.model = cfg.search_model
   where n.trashed_at is null
     and (p_kind is null or p_kind = 'note') and (p_id is null or n.id = p_id)
  union all
  select 'doc'::text, d.id, coalesce(m.failures = 0, false), coalesce(m.failures, 0), d.updated_at
    from public.docs d
   cross join cfg
    left join public.ai_marks m on m.doc_id = d.id and m.model = cfg.search_model
   where d.trashed_at is null
     and (p_kind is null or p_kind = 'doc') and (p_id is null or d.id = p_id);
$$;

-- pending: not fresh and still worth trying (a row that failed 3 times waits for its text to change).
create function public.ai_index_counts() returns table (total int, indexed int, pending int)
language sql stable security invoker set search_path = public
as $$
  select count(*)::int,
         (count(*) filter (where st.fresh))::int,
         (count(*) filter (where not st.fresh and st.failures < 3))::int
    from public.ai_state() st;
$$;

create function public.ai_stale(lim int default 8) returns table (kind text, id uuid)
language sql stable security invoker set search_path = public
as $$
  select st.kind, st.id from public.ai_state() st
   where not st.fresh and st.failures < 3
   order by st.failures, st.updated_at desc, st.id
   limit least(greatest(lim, 0), 16);
$$;

-- One row to embed: its text, hash and whether it is already up to date. Nothing for a trashed
-- or missing row.
create or replace function public.ai_source(p_kind text, p_id uuid)
returns table (title text, body text, hash text, fresh boolean)
language sql stable security invoker set search_path = public
as $$
  select n.title, n.body, public.ai_source_hash(n.title, n.body), st.fresh
    from public.notes n, public.ai_state('note', p_id) st
   where p_kind = 'note' and n.id = p_id and st.id = n.id
  union all
  select d.title, d.body, public.ai_source_hash(d.title, d.body), st.fresh
    from public.docs d, public.ai_state('doc', p_id) st
   where p_kind = 'doc' and d.id = p_id and st.id = d.id;
$$;

-- The hash of a row's current text, taking a share lock on it so a concurrent edit waits for this
-- transaction (and its trigger then drops what we write) or is already visible here. Null when
-- the row is trashed or gone.
create function public.ai_lock_hash(p_kind text, p_id uuid) returns text
language plpgsql security invoker set search_path = public
as $$
declare
  cur text;
begin
  if p_kind = 'note' then
    select public.ai_source_hash(n.title, n.body) into cur
      from public.notes n where n.id = p_id and n.trashed_at is null for share;
  else
    select public.ai_source_hash(d.title, d.body) into cur
      from public.docs d where d.id = p_id and d.trashed_at is null for share;
  end if;
  return cur;
end $$;

-- Replaces all pieces and the mark of one row in one transaction. p_chunks is a json array of
-- {heading, content, embedding} with the vector as text ("[0.1,0.2,...]"); it may be empty. Returns
-- false, writing nothing, when the row changed, was trashed or the search model changed since
-- p_hash/p_model were read, so a slow embedding never overwrites newer state.
create or replace function public.ai_replace_chunks(
  p_kind text, p_id uuid, p_hash text, p_model text, p_chunks jsonb
) returns boolean
language plpgsql security invoker set search_path = public
as $$
declare
  cur text;
begin
  if p_kind not in ('note', 'doc') or jsonb_typeof(p_chunks) <> 'array' then
    raise exception 'bad input' using errcode = '22023';
  end if;
  -- Two calls for one row queue here instead of colliding on the unique key.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  cur := public.ai_lock_hash(p_kind, p_id);
  if cur is null or cur <> p_hash
     or p_model <> (select a.search_model from public.ai_settings a) then
    return false;
  end if;
  delete from public.embeddings e
   where (p_kind = 'note' and e.note_id = p_id) or (p_kind = 'doc' and e.doc_id = p_id);
  delete from public.ai_marks m
   where (p_kind = 'note' and m.note_id = p_id) or (p_kind = 'doc' and m.doc_id = p_id);
  insert into public.embeddings (note_id, doc_id, chunk, content_hash, model, heading, content, embedding)
  select case when p_kind = 'note' then p_id end,
         case when p_kind = 'doc' then p_id end,
         (c.ord - 1)::int, p_hash, p_model,
         coalesce(c.v ->> 'heading', ''), coalesce(c.v ->> 'content', ''),
         (c.v ->> 'embedding')::extensions.vector
    from jsonb_array_elements(p_chunks) with ordinality as c(v, ord);
  insert into public.ai_marks (note_id, doc_id, content_hash, model)
  values (case when p_kind = 'note' then p_id end, case when p_kind = 'doc' then p_id end,
          p_hash, p_model);
  return true;
end $$;

-- Counts one failed attempt on a row (same guards as ai_replace_chunks). Three failures park the
-- row until its text changes, which drops the mark; a model change starts the count again.
create function public.ai_mark_failed(p_kind text, p_id uuid, p_hash text) returns boolean
language plpgsql security invoker set search_path = public
as $$
declare
  cur text;
  mdl text;
begin
  if p_kind not in ('note', 'doc') then
    raise exception 'bad input' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  cur := public.ai_lock_hash(p_kind, p_id);
  select a.search_model into mdl from public.ai_settings a;
  if cur is null or cur <> p_hash then
    return false;
  end if;
  if p_kind = 'note' then
    update public.ai_marks m
       set failures = case when m.model = mdl then m.failures + 1 else 1 end,
           model = mdl, content_hash = p_hash, failed_at = now()
     where m.note_id = p_id;
    if not found then
      insert into public.ai_marks (note_id, content_hash, model, failures, failed_at)
      values (p_id, p_hash, mdl, 1, now());
    end if;
  else
    update public.ai_marks m
       set failures = case when m.model = mdl then m.failures + 1 else 1 end,
           model = mdl, content_hash = p_hash, failed_at = now()
     where m.doc_id = p_id;
    if not found then
      insert into public.ai_marks (doc_id, content_hash, model, failures, failed_at)
      values (p_id, p_hash, mdl, 1, now());
    end if;
  end if;
  return true;
end $$;

-- Grants --------------------------------------------------------------------------------------
-- The trigger functions are never called by a client role, so they get no grant.

revoke execute on function public.ai_forget_note() from anon, public;
revoke execute on function public.ai_forget_doc() from anon, public;
revoke execute on function public.ai_state(text, uuid) from anon, public;
revoke execute on function public.ai_index_counts() from anon, public;
revoke execute on function public.ai_stale(int) from anon, public;
revoke execute on function public.ai_source(text, uuid) from anon, public;
revoke execute on function public.ai_lock_hash(text, uuid) from anon, public;
revoke execute on function public.ai_replace_chunks(text, uuid, text, text, jsonb) from anon, public;
revoke execute on function public.ai_mark_failed(text, uuid, text) from anon, public;
grant execute on function public.ai_state(text, uuid) to authenticated;
grant execute on function public.ai_index_counts() to authenticated;
grant execute on function public.ai_stale(int) to authenticated;
grant execute on function public.ai_source(text, uuid) to authenticated;
grant execute on function public.ai_lock_hash(text, uuid) to authenticated;
grant execute on function public.ai_replace_chunks(text, uuid, text, text, jsonb) to authenticated;
grant execute on function public.ai_mark_failed(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
