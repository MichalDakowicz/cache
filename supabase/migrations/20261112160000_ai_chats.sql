-- AI unit 2 (Ask + Find): passage retrieval for answers and saved chats.
--
-- Only notes and docs are ever read here (through their embeddings). Vault and env tables are
-- ciphertext and are deliberately not touched by anything in this file.
-- Every function is security invoker: the caller's RLS applies to every table read below.

-- Retrieval -------------------------------------------------------------------------------------

-- How many live notes and docs there are ("Searched 412 notes and docs").
create function public.ai_index_total() returns int
language sql stable security invoker set search_path = public
as $$
  select (select count(*) from public.notes n where n.trashed_at is null)::int
       + (select count(*) from public.docs d where d.trashed_at is null)::int;
$$;

-- The best pieces (chunks) of live notes and docs for a question. q is to_tsquery('simple', …)
-- syntax built from letters and digits only by the `ai` function; it may be empty. qvec is the
-- embedding of the question, or null for words only. Like search_all, the word list (top 50 by
-- ts_rank_cd over title, heading and piece text) and the meaning list (top 50 pieces of the current
-- search model closer than 0.68 cosine distance) are merged by reciprocal rank fusion, k = 60, but
-- here at piece level. The preferred note or doc, when given, comes first with all its pieces
-- (matched ones best first, then the rest in reading order) so "this doc" can be asked about
-- without the question matching any word of it.
create function public.ai_pieces(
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
    select 'note'::text as kind, n.id, n.title from public.notes n where n.trashed_at is null
    union all
    select 'doc'::text, d.id, d.title from public.docs d where d.trashed_at is null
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

-- Chats -----------------------------------------------------------------------------------------
-- Saved Ask conversations. Thinking text is never stored.

create table public.ai_chats (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  model text,
  context_k int,
  think text check (think in ('off', 'low', 'high'))
);
create index ai_chats_updated_idx on public.ai_chats (updated_at desc);

create table public.ai_turns (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.ai_chats (id) on delete cascade,
  position int not null,
  question text not null,
  answer text not null default '',
  sources jsonb not null default '[]',
  state text not null check (state in ('done', 'stopped', 'failed')),
  from_notes boolean not null default true,
  model text,
  created_at timestamptz not null default now(),
  unique (chat_id, position)
);
create index ai_turns_chat_idx on public.ai_turns (chat_id, position);

create trigger set_updated_at before update on public.ai_chats
  for each row execute function public.set_updated_at();

-- A turn written or changed counts as activity on its chat.
create function public.ai_turn_touch() returns trigger
language plpgsql security invoker set search_path = public
as $$
begin
  update public.ai_chats set updated_at = now() where id = new.chat_id;
  return null;
end $$;

create trigger touch_chat after insert or update on public.ai_turns
  for each row execute function public.ai_turn_touch();

do $$
declare t text;
begin
  foreach t in array array['ai_chats', 'ai_turns']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_all on public.%I for all to authenticated
                    using ((select public.cache_is_owner()))
                    with check ((select public.cache_is_owner()))', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Grants --------------------------------------------------------------------------------------

revoke execute on function public.ai_turn_touch() from anon, public;
revoke execute on function public.ai_index_total() from anon, public;
revoke execute on function public.ai_pieces(text, extensions.vector, int, text, uuid) from anon, public;
grant execute on function public.ai_index_total() to authenticated;
grant execute on function public.ai_pieces(text, extensions.vector, int, text, uuid) to authenticated;

notify pgrst, 'reload schema';
