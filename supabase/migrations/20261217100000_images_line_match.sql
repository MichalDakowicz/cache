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
