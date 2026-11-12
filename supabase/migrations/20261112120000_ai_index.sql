-- AI index: settings, chunked embeddings of notes and docs, hybrid (words + meaning) search.
--
-- Only notes and docs are ever embedded. Vault and env tables are ciphertext and are deliberately
-- not touched here or by the `ai` edge function.
-- Every function is security invoker: the caller's RLS applies to every table read below.

-- Settings: one row ---------------------------------------------------------------------------

create table public.ai_settings (
  id boolean primary key default true check (id),
  chat_model text not null default 'gemma4:e4b' check (char_length(chat_model) between 1 and 200),
  context_k int not null default 32 check (context_k in (4, 8, 16, 32, 128)),
  search_model text not null default 'embeddinggemma'
    check (char_length(search_model) between 1 and 200),
  updated_at timestamptz not null default now()
);

insert into public.ai_settings default values;

create trigger set_updated_at before update on public.ai_settings
  for each row execute function public.set_updated_at();

alter table public.ai_settings enable row level security;
create policy owner_all on public.ai_settings for all to authenticated
  using ((select public.cache_is_owner()))
  with check ((select public.cache_is_owner()));
revoke all on public.ai_settings from anon, public;
grant select, insert, update, delete on public.ai_settings to authenticated;

-- Chunks --------------------------------------------------------------------------------------
-- A note or doc is split into pieces; content_hash is the hash of the whole source and is the
-- same on every piece of it, so "up to date" is one comparison.

alter table public.embeddings
  add column heading text not null default '',
  add column content text not null default '';

-- One definition of "the source changed". The unit separator keeps ('ab', 'c') and ('a', 'bc')
-- apart.
create function public.ai_source_hash(title text, body text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(title, '') || chr(31) || coalesce(body, ''), 'UTF8')),
                'hex');
$$;

-- Every non-trashed note and doc with its source hash and whether its stored pieces match both
-- that hash and the current search model. A row with no text has nothing to embed, so it is
-- fresh once it has no pieces left.
create function public.ai_state(p_kind text default null, p_id uuid default null)
returns table (kind text, id uuid, hash text, fresh boolean, updated_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  with src as (
    select 'note'::text as kind, n.id, n.title, n.body, n.updated_at
      from public.notes n
     where n.trashed_at is null
       and (p_kind is null or p_kind = 'note') and (p_id is null or n.id = p_id)
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at
      from public.docs d
     where d.trashed_at is null
       and (p_kind is null or p_kind = 'doc') and (p_id is null or d.id = p_id)
  ),
  cfg as (select a.search_model from public.ai_settings a)
  select s.kind, s.id, h.hash,
         case
           when btrim(s.title || s.body) = '' then not exists (
             select 1 from public.embeddings e
              where (s.kind = 'note' and e.note_id = s.id) or (s.kind = 'doc' and e.doc_id = s.id))
           else exists (
             select 1 from public.embeddings e
              where ((s.kind = 'note' and e.note_id = s.id) or (s.kind = 'doc' and e.doc_id = s.id))
                and e.content_hash = h.hash and e.model = cfg.search_model)
         end,
         s.updated_at
    from src s
   cross join cfg
   cross join lateral (select public.ai_source_hash(s.title, s.body) as hash) h;
$$;

create function public.ai_index_counts() returns table (total int, indexed int)
language sql stable security invoker set search_path = public
as $$
  select count(*)::int, (count(*) filter (where st.fresh))::int from public.ai_state() st;
$$;

create function public.ai_stale(lim int default 8) returns table (kind text, id uuid)
language sql stable security invoker set search_path = public
as $$
  select st.kind, st.id from public.ai_state() st
   where not st.fresh
   order by st.updated_at desc, st.id
   limit least(greatest(lim, 0), 16);
$$;

-- One row to embed: its text, hash and whether it is already up to date. Nothing for a trashed
-- or missing row.
create function public.ai_source(p_kind text, p_id uuid)
returns table (title text, body text, hash text, fresh boolean)
language sql stable security invoker set search_path = public
as $$
  select n.title, n.body, st.hash, st.fresh
    from public.notes n, public.ai_state('note', p_id) st
   where p_kind = 'note' and n.id = p_id and st.id = n.id
  union all
  select d.title, d.body, st.hash, st.fresh
    from public.docs d, public.ai_state('doc', p_id) st
   where p_kind = 'doc' and d.id = p_id and st.id = d.id;
$$;

-- Replaces all pieces of one row in one transaction. p_chunks is a json array of
-- {heading, content, embedding} with the vector as text ("[0.1,0.2,…]"). Returns false, writing
-- nothing, when the row changed, was trashed or the search model changed since p_hash/p_model were
-- read, so a slow embedding never overwrites newer state.
create function public.ai_replace_chunks(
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
  select st.hash into cur from public.ai_state(p_kind, p_id) st;
  if cur is null or cur <> p_hash
     or p_model <> (select a.search_model from public.ai_settings a) then
    return false;
  end if;
  delete from public.embeddings e
   where (p_kind = 'note' and e.note_id = p_id) or (p_kind = 'doc' and e.doc_id = p_id);
  insert into public.embeddings (note_id, doc_id, chunk, content_hash, model, heading, content, embedding)
  select case when p_kind = 'note' then p_id end,
         case when p_kind = 'doc' then p_id end,
         (c.ord - 1)::int, p_hash, p_model,
         coalesce(c.v ->> 'heading', ''), coalesce(c.v ->> 'content', ''),
         (c.v ->> 'embedding')::extensions.vector
    from jsonb_array_elements(p_chunks) with ordinality as c(v, ord);
  return true;
end $$;

-- Hybrid search ---------------------------------------------------------------------------------
-- q is to_tsquery('simple', …) syntax, already sanitised by the client (see search.sql); it may be
-- empty. qvec is the embedding of what the user typed, or null for words only, which ranks exactly
-- as before. With qvec the word list (top 50 by ts_rank_cd) and the meaning list (top 50 notes and
-- docs by their closest piece of the current search model) are merged by reciprocal rank fusion,
-- k = 60. rank is the fused score.
--
-- Meaning hits must be closer than 0.68 cosine distance, so a query that matches nothing returns
-- nothing instead of the nearest junk. Tuned on the owner's notes on 2026-11-12 (relevant notes
-- 0.53-0.65, unrelated or nonsense queries 0.70 and above); revisit as notes grow. Retune by
-- replacing this function.
-- Pieces are scanned exactly (no hnsw index) because the filters would make an approximate scan
-- drop rows; fine at the size of one person's notes.
-- Snippets: ts_headline when words matched (hits wrapped in U+E000 … U+E001), else the first 18
-- words of the closest piece, without those markers.

drop function public.search_all(text, int);

create function public.search_all(q text, lim int default 20, qvec extensions.vector(768) default null)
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
    select 'note'::text as kind, n.id, n.title, n.body, n.updated_at, n.pinned, n.fts
      from public.notes n where n.trashed_at is null
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at, false, d.fts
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
     where exists (select 1 from src s where s.kind = p.kind and s.id = p.id)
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

-- Grants --------------------------------------------------------------------------------------

revoke execute on function public.ai_source_hash(text, text) from anon, public;
revoke execute on function public.ai_state(text, uuid) from anon, public;
revoke execute on function public.ai_index_counts() from anon, public;
revoke execute on function public.ai_stale(int) from anon, public;
revoke execute on function public.ai_source(text, uuid) from anon, public;
revoke execute on function public.ai_replace_chunks(text, uuid, text, text, jsonb) from anon, public;
revoke execute on function public.search_all(text, int, extensions.vector) from anon, public;
grant execute on function public.ai_source_hash(text, text) to authenticated;
grant execute on function public.ai_state(text, uuid) to authenticated;
grant execute on function public.ai_index_counts() to authenticated;
grant execute on function public.ai_stale(int) to authenticated;
grant execute on function public.ai_source(text, uuid) to authenticated;
grant execute on function public.ai_replace_chunks(text, uuid, text, text, jsonb) to authenticated;
grant execute on function public.search_all(text, int, extensions.vector) to authenticated;

notify pgrst, 'reload schema';
