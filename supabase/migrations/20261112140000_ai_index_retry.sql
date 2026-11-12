-- AI index: parked rows retry after a day, rows just edited are left to the per-row embed, and a
-- failure is not counted for a row a parallel call has just indexed. Replaces three functions of
-- 20261112130000_ai_index_marks.sql in place (same signatures); nothing else changes.

-- pending: not fresh and worth trying now: it failed fewer than 3 times, or its last failure is
-- over 24 hours old. A row edited in the last 15 seconds is not counted either: the client embeds
-- it once typing stops, and counting it would keep a catch-up loop asking for work it cannot get.
create or replace function public.ai_index_counts() returns table (total int, indexed int, pending int)
language sql stable security invoker set search_path = public
as $$
  select count(*)::int,
         (count(*) filter (where st.fresh))::int,
         (count(*) filter (
            where not st.fresh
              and st.updated_at < now() - interval '15 seconds'
              and (st.failures < 3 or m.failed_at < now() - interval '24 hours')
         ))::int
    from public.ai_state() st
    left join public.ai_marks m
      on (st.kind = 'note' and m.note_id = st.id) or (st.kind = 'doc' and m.doc_id = st.id);
$$;

create or replace function public.ai_stale(lim int default 8) returns table (kind text, id uuid)
language sql stable security invoker set search_path = public
as $$
  select st.kind, st.id
    from public.ai_state() st
    left join public.ai_marks m
      on (st.kind = 'note' and m.note_id = st.id) or (st.kind = 'doc' and m.doc_id = st.id)
   where not st.fresh
     and st.updated_at < now() - interval '15 seconds'
     and (st.failures < 3 or m.failed_at < now() - interval '24 hours')
   order by st.failures, st.updated_at desc, st.id
   limit least(greatest(lim, 0), 16);
$$;

-- Counts one failed attempt on a row (same guards as ai_replace_chunks). Three failures park the
-- row for 24 hours or until its text changes, which drops the mark; a model change starts the
-- count again. False, changing nothing, when the row already has a clean mark for this text and
-- the current model: a parallel call just indexed it.
create or replace function public.ai_mark_failed(p_kind text, p_id uuid, p_hash text) returns boolean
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
  if exists (
    select 1 from public.ai_marks m
     where ((p_kind = 'note' and m.note_id = p_id) or (p_kind = 'doc' and m.doc_id = p_id))
       and m.content_hash = p_hash and m.model = mdl and m.failures = 0
  ) then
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

-- create or replace keeps the grants, but they are stated again so this file stands alone.
revoke execute on function public.ai_index_counts() from anon, public;
revoke execute on function public.ai_stale(int) from anon, public;
revoke execute on function public.ai_mark_failed(text, uuid, text) from anon, public;
grant execute on function public.ai_index_counts() to authenticated;
grant execute on function public.ai_stale(int) to authenticated;
grant execute on function public.ai_mark_failed(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
