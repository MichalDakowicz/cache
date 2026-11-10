-- Ranked full-text search over notes and docs ---------------------------------
-- Vault and env tables are ciphertext and are deliberately not touched here.
--
-- q is to_tsquery('simple', …) syntax, already sanitised by the client: words joined
-- with & | ! <->, the last word usually carrying :* for prefix matching.
-- Hits in the snippet are wrapped in U+E000 … U+E001 (private-use characters that never
-- occur in real text) for the client to highlight.
-- security invoker: the caller's RLS applies to every table read below.

create function public.search_all(q text, lim int default 20)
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
set search_path = public
as $$
  with query as (
    select to_tsquery('simple', q) as tsq
  ),
  hits as (
    select 'note'::text as kind, n.id, n.title, n.body, n.updated_at, n.pinned,
           ts_rank_cd(n.fts, query.tsq)::real as rank
      from public.notes n, query
     where n.trashed_at is null and n.fts @@ query.tsq
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at, false,
           ts_rank_cd(d.fts, query.tsq)::real
      from public.docs d, query
     where d.trashed_at is null and d.fts @@ query.tsq
  ),
  best as (
    select h.* from hits h
     order by h.rank desc, h.updated_at desc, h.id
     limit least(greatest(lim, 0), 50)
  )
  select b.kind, b.id, b.title,
         ts_headline(
           'simple', b.body, query.tsq,
           'StartSel=' || chr(57344) || ', StopSel=' || chr(57345)
             || ', MaxFragments=1, MinWords=8, MaxWords=18, ShortWord=0'
         ) as snippet,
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
         b.rank
    from best b, query
   order by b.rank desc, b.updated_at desc, b.id;
$$;

revoke execute on function public.search_all(text, int) from anon, public;
grant execute on function public.search_all(text, int) to authenticated;
