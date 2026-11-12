-- Keep out of AI: a note or doc can be kept out of everything AI does with it.
--
-- ai_excluded is an ordinary editable column (the tables grant the owner's role everything
-- table-wide, and row security is unchanged). Turning it on deletes the item's pieces and mark in
-- the same transaction; the functions below, which are the only ways AI reads notes and docs,
-- ignore an excluded row, so nothing embeds, retrieves or counts it. Ctrl K word search still finds
-- it: only the meaning half of search_all skips it. Turning it off needs no work here: the row has
-- no mark, so ai_state lists it as stale and the catch-up pass (or the client's own embed) indexes it.
-- Replaces in place (same signatures): search_all (20261112120000_ai_index.sql), ai_index_total and
-- ai_pieces (20261112160000_ai_chats.sql), ai_state and ai_lock_hash (20261112130000_ai_index_marks.sql).

alter table public.notes add column if not exists ai_excluded boolean not null default false;
alter table public.docs add column if not exists ai_excluded boolean not null default false;

drop trigger if exists ai_forget_excluded on public.notes;
create trigger ai_forget_excluded after update of ai_excluded on public.notes
  for each row
  when (new.ai_excluded and not old.ai_excluded)
  execute function public.ai_forget_note();

drop trigger if exists ai_forget_excluded on public.docs;
create trigger ai_forget_excluded after update of ai_excluded on public.docs
  for each row
  when (new.ai_excluded and not old.ai_excluded)
  execute function public.ai_forget_doc();

-- Every non-trashed, non-excluded note and doc, fresh when it has a mark for the current search
-- model with no failures. failures is that count (0 without a mark or after a model change).
create or replace function public.ai_state(p_kind text default null, p_id uuid default null)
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
   where n.trashed_at is null and not n.ai_excluded
     and (p_kind is null or p_kind = 'note') and (p_id is null or n.id = p_id)
  union all
  select 'doc'::text, d.id, coalesce(m.failures = 0, false), coalesce(m.failures, 0), d.updated_at
    from public.docs d
   cross join cfg
    left join public.ai_marks m on m.doc_id = d.id and m.model = cfg.search_model
   where d.trashed_at is null and not d.ai_excluded
     and (p_kind is null or p_kind = 'doc') and (p_id is null or d.id = p_id);
$$;

-- The hash of a row's current text, taking a share lock on it so a concurrent edit or exclusion
-- waits for this transaction (and its trigger then drops what we write) or is already visible
-- here. Null when the row is trashed, excluded or gone.
create or replace function public.ai_lock_hash(p_kind text, p_id uuid) returns text
language plpgsql security invoker set search_path = public
as $$
declare
  cur text;
begin
  if p_kind = 'note' then
    select public.ai_source_hash(n.title, n.body) into cur
      from public.notes n where n.id = p_id and n.trashed_at is null and not n.ai_excluded for share;
  else
    select public.ai_source_hash(d.title, d.body) into cur
      from public.docs d where d.id = p_id and d.trashed_at is null and not d.ai_excluded for share;
  end if;
  return cur;
end $$;

-- How many live notes and docs AI may read ("Searched 412 notes and docs").
create or replace function public.ai_index_total() returns int
language sql stable security invoker set search_path = public
as $$
  select (select count(*) from public.notes n where n.trashed_at is null and not n.ai_excluded)::int
       + (select count(*) from public.docs d where d.trashed_at is null and not d.ai_excluded)::int;
$$;

-- The best pieces (chunks) of live, non-excluded notes and docs for a question; otherwise as in
-- 20261112160000_ai_chats.sql.
create or replace function public.ai_pieces(
  q text,
  qvec extensions.vector(768) default null,
  lim int default 8,
  prefer_kind text default null,
  prefer_id uuid default null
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
    select 'note'::text as kind, n.id, n.title from public.notes n where n.trashed_at is null and not n.ai_excluded
    union all
    select 'doc'::text, d.id, d.title from public.docs d where d.trashed_at is null and not d.ai_excluded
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

-- Hybrid search: as in 20261112120000_ai_index.sql, but the meaning half skips excluded rows.
create or replace function public.search_all(q text, lim int default 20, qvec extensions.vector(768) default null)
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
      from public.notes n where n.trashed_at is null
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at, false, d.fts, d.ai_excluded
      from public.docs d where d.trashed_at is null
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

-- create or replace keeps the grants, but they are stated again so this file stands alone.
revoke execute on function public.ai_state(text, uuid) from anon, public;
revoke execute on function public.ai_lock_hash(text, uuid) from anon, public;
revoke execute on function public.ai_index_total() from anon, public;
revoke execute on function public.ai_pieces(text, extensions.vector, int, text, uuid) from anon, public;
revoke execute on function public.search_all(text, int, extensions.vector) from anon, public;
grant execute on function public.ai_state(text, uuid) to authenticated;
grant execute on function public.ai_lock_hash(text, uuid) to authenticated;
grant execute on function public.ai_index_total() to authenticated;
grant execute on function public.ai_pieces(text, extensions.vector, int, text, uuid) to authenticated;
grant execute on function public.search_all(text, int, extensions.vector) to authenticated;

notify pgrst, 'reload schema';
