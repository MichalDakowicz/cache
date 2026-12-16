-- Dry run of 20261216100000_images.sql. Run it AFTER the migration, on the Cache database only:
--
--   psql -U postgres -d postgres -v ON_ERROR_STOP=1 -1 -f supabase/tests/images_dryrun.sql
--
-- Everything happens inside one transaction that ends in a rollback, so nothing stays. It borrows the
-- instance's owner id (the one row in auth.users) to act as the owner, and a random uuid as "someone
-- else". Any failed check raises 'FAIL: ...' and stops the script (ON_ERROR_STOP).

begin;

select set_config('t.owner', (select id::text from auth.users), true);
select set_config('t.other', gen_random_uuid()::text, true);

-- Fixtures as postgres -------------------------------------------------------------------------------
-- I1 is in N's body, I2 is not; T is a note trashed 31 days ago with image I3; G holds I4 and is
-- deleted for good by the owner.

alter table public.notes disable trigger stamp_trashed_at;
insert into public.notes (id, title, body) values
  ('00000000-0000-4000-8000-0000000000b1', 'n',
   E'![](cache-image:00000000-0000-4000-8000-0000000000c1 "header")\nzzimgbody\n![zzimgcap words](cache-image:00000000-0000-4000-8000-0000000000c1)');
insert into public.notes (id, title, body, trashed_at) values
  ('00000000-0000-4000-8000-0000000000b2', 't',
   '![](cache-image:00000000-0000-4000-8000-0000000000c3)', now() - interval '31 days');
insert into public.notes (id, title, body) values
  ('00000000-0000-4000-8000-0000000000b3', 'g', '![](cache-image:00000000-0000-4000-8000-0000000000c4)');
alter table public.notes enable trigger stamp_trashed_at;
insert into public.docs (id, title, body) values
  ('00000000-0000-4000-8000-0000000000d1', 'd', 'doc text');

do $$
declare
  r text;
  p text;
begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'FAIL: expected exactly one owner in auth.users';
  end if;
  if (select public or file_size_limit <> 26214400 from storage.buckets where id = 'images') then
    raise exception 'FAIL: the images bucket is public or has the wrong size limit';
  end if;
  foreach r in array array['anon', 'authenticated'] loop
    foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'UPDATE'] loop
      if has_table_privilege(r, 'public.images', p) then
        raise exception 'FAIL: % has % on images', r, p;
      end if;
    end loop;
  end loop;
  if has_table_privilege('anon', 'public.images', 'SELECT') then
    raise exception 'FAIL: anon can read images';
  end if;
  if has_column_privilege('authenticated', 'public.images', 'gone_at', 'INSERT')
     or has_column_privilege('authenticated', 'public.images', 'missing_since', 'INSERT') then
    raise exception 'FAIL: a client can write the server-owned columns';
  end if;

  -- full-text reads a token as its caption
  if not (select fts @@ to_tsquery('simple', 'zzimgcap') from public.notes
           where id = '00000000-0000-4000-8000-0000000000b1') then
    raise exception 'FAIL: fts lost the caption';
  end if;
  if (select fts @@ to_tsquery('simple', 'cache') or fts @@ to_tsquery('simple', 'image')
             or fts @@ to_tsquery('simple', '0000000000c1') or fts @@ to_tsquery('simple', 'header')
        from public.notes where id = '00000000-0000-4000-8000-0000000000b1') then
    raise exception 'FAIL: fts holds the token';
  end if;
end $$;

-- Anyone who is not the owner (a random user id) ----------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.other'), 'role', 'authenticated', 'is_anonymous', false)::text, true);

do $$
begin
  begin
    insert into public.images (id, note_id, mime, bytes, original_mime, original_bytes)
      values ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000b1',
              'image/webp', 1, 'image/png', 1);
    raise exception 'FAIL: a non-owner added an image';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name)
      values ('images', current_setting('t.other') || '/x/display.webp');
    raise exception 'FAIL: a non-owner stored a file in their own folder';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name)
      values ('images', current_setting('t.owner') || '/x/display.webp');
    raise exception 'FAIL: a non-owner stored a file in the owner''s folder';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The owner --------------------------------------------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.owner'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
select set_config('request.jwt.claim.sub', current_setting('t.owner'), true);

do $$
declare
  n constant uuid := '00000000-0000-4000-8000-0000000000b1';
  i1 constant uuid := '00000000-0000-4000-8000-0000000000c1';
  i2 constant uuid := '00000000-0000-4000-8000-0000000000c2';
  folder text := current_setting('t.owner') || '/' || i1::text;
begin
  insert into public.images (id, note_id, mime, width, height, bytes, original_mime, original_bytes, original_name)
    values (i1, n, 'image/webp', 2560, 1440, 1000, 'image/jpeg', 5000, 'cat.jpg'),
           (i2, n, 'image/webp', 10, 10, 10, 'image/png', 20, null),
           ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000b2',
            'image/gif', 1, 1, 1, 'image/gif', 1, null),
           ('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000b3',
            'image/webp', 1, 1, 1, 'image/png', 1, null);
  if (select missing_since from public.images where id = i1) is not null
     or (select missing_since from public.images where id = i2) is null then
    raise exception 'FAIL: missing_since on insert does not follow the body';
  end if;
  if (select count(*) from public.images where gone_at is null) < 4 then
    raise exception 'FAIL: the owner does not see their images';
  end if;

  begin
    insert into public.images (id, note_id, doc_id, mime, bytes, original_mime, original_bytes)
      values (gen_random_uuid(), n, '00000000-0000-4000-8000-0000000000d1', 'image/webp', 1, 'image/png', 1);
    raise exception 'FAIL: an image with two parents';
  exception when check_violation then null;
  end;
  begin
    insert into public.images (id, mime, bytes, original_mime, original_bytes)
      values (gen_random_uuid(), 'image/webp', 1, 'image/png', 1);
    raise exception 'FAIL: an image without a parent';
  exception when check_violation then null;
  end;
  begin
    update public.images set bytes = 2 where id = i1;
    raise exception 'FAIL: a client updated an image row';
  exception when insufficient_privilege then null;
  end;
  delete from public.images where id = i1;
  if not exists (select 1 from public.images where id = i1) then
    raise exception 'FAIL: a client deleted a live image row';
  end if;

  -- removing the token stamps missing_since; Undo clears it
  update public.notes set body = 'zzimgbody' where id = n;
  if (select missing_since from public.images where id = i1) is null then
    raise exception 'FAIL: removing the token did not stamp missing_since';
  end if;
  update public.notes
     set body = E'zzimgbody\n![zzimgcap words](cache-image:00000000-0000-4000-8000-0000000000c1)' where id = n;
  if (select missing_since from public.images where id = i1) is not null then
    raise exception 'FAIL: Undo did not clear missing_since';
  end if;

  -- search_all's snippet reads the caption
  if exists (select 1 from public.search_all('zzimgcap', 10) where snippet like '%cache-image%')
     or not exists (select 1 from public.search_all('zzimgcap', 10) where id = n) then
    raise exception 'FAIL: search_all does not read the token as its caption';
  end if;

  -- own files, own folder only
  insert into storage.objects (bucket_id, name) values ('images', folder || '/display.webp');
  insert into storage.objects (bucket_id, name) values ('images', folder || '/original.jpg');
  if (select count(*) from storage.objects where bucket_id = 'images' and name like folder || '/%') <> 2 then
    raise exception 'FAIL: the owner cannot read back their files';
  end if;
  begin
    insert into storage.objects (bucket_id, name)
      values ('images', current_setting('t.other') || '/x/display.webp');
    raise exception 'FAIL: the owner stored a file outside their folder';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Anon ------------------------------------------------------------------------------------------

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform count(*) from public.images;
    raise exception 'FAIL: anon can read images';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from storage.objects where bucket_id = 'images') then
    raise exception 'FAIL: anon sees image files';
  end if;
exception when insufficient_privilege then null;
end $$;

-- Gone: purge, delete forever, then the client's clean-up ------------------------------------------

reset role;
update public.images set missing_since = now() - interval '31 days'
 where id = '00000000-0000-4000-8000-0000000000c2';

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.owner'), 'role', 'authenticated', 'is_anonymous', false)::text, true);

do $$
declare
  gone uuid[];
begin
  perform public.purge_trash();
  delete from public.notes where id = '00000000-0000-4000-8000-0000000000b3';
  select array_agg(id order by id) into gone from public.images where gone_at is not null;
  if gone is distinct from array['00000000-0000-4000-8000-0000000000c2',
                                 '00000000-0000-4000-8000-0000000000c3',
                                 '00000000-0000-4000-8000-0000000000c4']::uuid[] then
    raise exception 'FAIL: gone images are %', gone;
  end if;
  if (select note_id from public.images where id = '00000000-0000-4000-8000-0000000000c3') is not null then
    raise exception 'FAIL: a purged note left its id on the image';
  end if;
  delete from public.images where gone_at is not null;
  if (select count(*) from public.images where id in ('00000000-0000-4000-8000-0000000000c2',
        '00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000c4')) <> 0
     or not exists (select 1 from public.images where id = '00000000-0000-4000-8000-0000000000c1') then
    raise exception 'FAIL: deleting gone rows';
  end if;
end $$;

rollback;
