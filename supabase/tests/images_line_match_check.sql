-- Proves 20261217100000_images_line_match.sql applies, and behaves, without keeping anything: the
-- migration's full body, then images_line_match_dryrun.sql's checks, in one transaction that is
-- rolled back. On the Cache database only (20261216100000_images.sql already applied), as the role
-- that will apply the migration for real:
--
--   psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/images_line_match_check.sql
--
-- (no `-1`: the begin and rollback are here.) It ends with ROLLBACK when everything passed; a
-- 'FAIL: ...' or any error stops it, and the rollback still happens when psql exits.
--
-- Generated, never edited by hand: after changing the migration or the dry run, rebuild it with
--   node scripts/images-migration-check.mjs
-- (the migration file, then the dry run between its begin; and rollback;).

begin;

-- The migration -----------------------------------------------------------------------------------

-- Images: a body holds an image only through a token alone on its line, as the apps read it.
--
-- 20261216100000_images.sql matched 'cache-image:<id>' anywhere in a body, so a token pasted
-- mid-line kept an image alive (or brought a gone one back) while no app showed it, and its files
-- were never freed. Every server decision about whether a body holds an image goes through
-- image_in_body(): images_stamp (missing_since on insert, the move to another body when a parent
-- goes), images_follow_body (revive within 7 days, missing_since on edit) and purge_trash (through
-- missing_since and images_stamp). Redefining it fixes them all; their own definitions stay.
--
-- The pattern is IMAGE_LINE (supabase/functions/_shared/imageTokens.ts) and image_captions()'s,
-- with the id captured and compared lowercase. 'n': ^ and $ match at line breaks and [^…] never
-- crosses one. Token lines inside ``` fences still count: the apps' token parsing (findImageTokens,
-- splitImages) does not skip fences either, and counting one more line only ever keeps files.
-- The strpos is a cheap first pass for the scan over every note and doc.

create or replace function public.image_in_body(p_id uuid, p_body text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select strpos(lower(coalesce(p_body, '')), 'cache-image:' || p_id::text) > 0
     and exists (
       select 1
         from regexp_matches(
                p_body,
                '^[ \t]*!\[(?:[^\\\]]|\\.)*\]\(cache-image:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?: "(?:header|attachment)")?\)[ \t]*\r?$',
                'gn') as m
        where lower(m[1]) = p_id::text);
$$;

revoke execute on function public.image_in_body(uuid, text) from anon, authenticated, public;

-- The dry run -------------------------------------------------------------------------------------


-- image_in_body itself ---------------------------------------------------------------------------

do $$
declare
  i constant uuid := '00000000-0000-4000-9000-0000000000e1';
  t constant text := 'cache-image:00000000-0000-4000-9000-0000000000e1';
begin
  if public.image_in_body(i, 'see ![](' || t || ') here')
     or public.image_in_body(i, 'see ![](' || t || ')')
     or public.image_in_body(i, '![](' || t || ') after')
     or public.image_in_body(i, E'a\n`![](' || t || E')`\nb')
     or public.image_in_body(i, t)
     or public.image_in_body(i, '![](' || t || ' "HEADER")')
     or public.image_in_body(i, '![](' || t || ' "footer")')
     or public.image_in_body(i, E'![a\nb](' || t || ')')
     or public.image_in_body(i, '![](cache-image:00000000-0000-4000-9000-0000000000e2)')
     or public.image_in_body(i, null) then
    raise exception 'FAIL: a token that is not alone on its line counts';
  end if;
  if not public.image_in_body(i, '![](' || t || ')')
     or not public.image_in_body(i, E'x\n   ![cap](' || t || E')\ny')
     or not public.image_in_body(i, E'x\n\t![](' || t || E' "header")  \r\ny')
     or not public.image_in_body(i, E'x\r\n![](' || t || E' "attachment")\r\n')
     or not public.image_in_body(i, '![a\]b\\](' || t || ')')
     or not public.image_in_body(i, 'mid ![](' || t || E') line\n![](' || t || ')')
     or not public.image_in_body(i, E'```\n![](' || t || E')\n```')
     or not public.image_in_body(i, '![](cache-image:' || upper(i::text) || ')') then
    raise exception 'FAIL: a token alone on its line does not count';
  end if;
  if has_function_privilege('authenticated', 'public.image_in_body(uuid, text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.image_in_body(uuid, text)', 'EXECUTE') then
    raise exception 'FAIL: a client can call image_in_body';
  end if;
end $$;

-- Fixtures ------------------------------------------------------------------------------------------

select set_config('t.owner', (select id::text from auth.users), true);

insert into public.notes (id, title, body) values
  ('00000000-0000-4000-9000-0000000000a1', 'a1',
   E'  ![](cache-image:00000000-0000-4000-9000-0000000000e1)\nsee ![](cache-image:00000000-0000-4000-9000-0000000000e2) here'),
  ('00000000-0000-4000-9000-0000000000a2', 'a2', '![](cache-image:00000000-0000-4000-9000-0000000000e3)'),
  ('00000000-0000-4000-9000-0000000000a3', 'a3', '![](cache-image:00000000-0000-4000-9000-0000000000e4)'),
  ('00000000-0000-4000-9000-0000000000a4', 'a4', 'copy: ![](cache-image:00000000-0000-4000-9000-0000000000e4)'),
  ('00000000-0000-4000-9000-0000000000a5', 'a5', '![](cache-image:00000000-0000-4000-9000-0000000000e5)');
insert into public.docs (id, title, body) values
  ('00000000-0000-4000-9000-0000000000d1', 'd1',
   E'![a\\]b](cache-image:00000000-0000-4000-9000-0000000000e5 "header")\r\ntext');

-- As the owner --------------------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.owner'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
select set_config('request.jwt.claim.sub', current_setting('t.owner'), true);

do $$
declare
  a1 constant uuid := '00000000-0000-4000-9000-0000000000a1';
  e1 constant uuid := '00000000-0000-4000-9000-0000000000e1';
  e2 constant uuid := '00000000-0000-4000-9000-0000000000e2';
  e3 constant uuid := '00000000-0000-4000-9000-0000000000e3';
  e4 constant uuid := '00000000-0000-4000-9000-0000000000e4';
  e5 constant uuid := '00000000-0000-4000-9000-0000000000e5';
begin
  insert into public.images (id, note_id, mime, bytes, original_mime, original_bytes)
    values (e1, a1, 'image/webp', 1, 'image/png', 1),
           (e2, a1, 'image/webp', 1, 'image/png', 1),
           (e3, '00000000-0000-4000-9000-0000000000a2', 'image/webp', 1, 'image/png', 1),
           (e4, '00000000-0000-4000-9000-0000000000a3', 'image/webp', 1, 'image/png', 1),
           (e5, '00000000-0000-4000-9000-0000000000a5', 'image/webp', 1, 'image/png', 1);

  -- missing_since on insert and on edit
  if (select missing_since from public.images where id = e1) is not null then
    raise exception 'FAIL: an indented token line did not count on insert';
  end if;
  if (select missing_since from public.images where id = e2) is null then
    raise exception 'FAIL: a mid-line token kept an image from missing on insert';
  end if;
  update public.notes set body = 'see ![](cache-image:00000000-0000-4000-9000-0000000000e1) here'
   where id = a1;
  if (select missing_since from public.images where id = e1) is null then
    raise exception 'FAIL: a token moved mid-line did not stamp missing_since';
  end if;
  update public.notes set body = E'see\r\n![](cache-image:00000000-0000-4000-9000-0000000000e1 "attachment")\r\n'
   where id = a1;
  if (select missing_since from public.images where id = e1) is not null then
    raise exception 'FAIL: a CRLF attachment line did not clear missing_since';
  end if;

  -- moving when a parent goes: only to a body that holds the token on its own line
  delete from public.notes where id in ('00000000-0000-4000-9000-0000000000a2',
                                        '00000000-0000-4000-9000-0000000000a3',
                                        '00000000-0000-4000-9000-0000000000a5');
  if (select gone_at is null from public.images where id = e3) then
    raise exception 'FAIL: an image with no body left is not gone';
  end if;
  if (select gone_at is null or note_id is not null from public.images where id = e4) then
    raise exception 'FAIL: a mid-line token kept an image alive when its note went';
  end if;
  if (select gone_at is not null or doc_id is distinct from '00000000-0000-4000-9000-0000000000d1'
        from public.images where id = e5) then
    raise exception 'FAIL: a header line with an escaped caption did not take the image in';
  end if;

  -- revive within the grace: only a token on its own line brings an image back
  update public.notes set body = body || 'x ![](cache-image:00000000-0000-4000-9000-0000000000e3)'
   where id = a1;
  if (select gone_at is null from public.images where id = e3) then
    raise exception 'FAIL: a mid-line token brought a gone image back';
  end if;
  update public.notes set body = body || E'\r\n ![](cache-image:00000000-0000-4000-9000-0000000000e3) \r\n'
   where id = a1;
  if (select gone_at is not null or note_id is distinct from a1 or missing_since is not null
        from public.images where id = e3) then
    raise exception 'FAIL: a token on its own CRLF line did not bring a gone image back';
  end if;
end $$;

rollback;
