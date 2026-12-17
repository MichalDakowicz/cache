-- Dry run of 20261216100000_images.sql's behaviour, on the Cache database only. Either:
--
--   * after the migration is applied:
--       psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/images_dryrun.sql
--   * before it is applied: images_migration_check.sql runs the migration and this script's body
--     in one transaction that is rolled back.
--
-- No `-1`: the script has its own begin and rollback (with -1 psql wraps it in a second transaction
-- and the rollback here would end that one early). Nothing stays. It borrows the instance's owner
-- id (the one row in auth.users) to act as the owner, and a random uuid as "someone else". Any
-- failed check raises 'FAIL: ...' and stops the script (ON_ERROR_STOP). Run it as the role that
-- applied the migration (it owns public.images and turns a trigger off for one fixture).
--
-- Ids: b* notes, d* docs, c* images; every check looks only at these (00000000-0000-4000-8000-…),
-- so images the instance already has never get in the way.
--   c1 in N (b1)'s body; c2 in N's row but not its body; c3 in T (b2), trashed 31 days ago;
--   c4 in G (b3), deleted for good; c5 in F (b5), deleted for good, its token copied into doc D2;
--   c6 in doc D1; c8 in N's row, out of N's body for 31 days, its token copied into note B6.

begin;

select set_config('t.owner', (select id::text from auth.users), true);
select set_config('t.other', gen_random_uuid()::text, true);

-- Fixtures as postgres -------------------------------------------------------------------------------

alter table public.notes disable trigger stamp_trashed_at;
insert into public.notes (id, title, body) values
  ('00000000-0000-4000-8000-0000000000b1', 'n',
   E'![](cache-image:00000000-0000-4000-8000-0000000000c1 "header")\nzzimgbody\n![zzimgcap words](cache-image:00000000-0000-4000-8000-0000000000c1)');
insert into public.notes (id, title, body, trashed_at) values
  ('00000000-0000-4000-8000-0000000000b2', 't',
   '![](cache-image:00000000-0000-4000-8000-0000000000c3)', now() - interval '31 days');
insert into public.notes (id, title, body) values
  ('00000000-0000-4000-8000-0000000000b3', 'g', '![](cache-image:00000000-0000-4000-8000-0000000000c4)'),
  ('00000000-0000-4000-8000-0000000000b5', 'f', '![](cache-image:00000000-0000-4000-8000-0000000000c5)'),
  ('00000000-0000-4000-8000-0000000000b6', 'copy', E'pasted\n![](cache-image:00000000-0000-4000-8000-0000000000c8)');
alter table public.notes enable trigger stamp_trashed_at;
insert into public.docs (id, title, body) values
  ('00000000-0000-4000-8000-0000000000d1', 'd', E'doc text\n![](cache-image:00000000-0000-4000-8000-0000000000c6)'),
  ('00000000-0000-4000-8000-0000000000d2', 'd2', '![copied](cache-image:00000000-0000-4000-8000-0000000000c5)');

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
  if (select allowed_mime_types from storage.buckets where id = 'images')
     is distinct from array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif',
                            'image/heic', 'image/heif'] then
    raise exception 'FAIL: the images bucket takes other types than checkImageInput';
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

-- Anyone who is not the owner, before the owner has anything ---------------------------------------
-- Storage triggers can refuse with 42501 too, so a storage refusal must name row-level security.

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
  exception when insufficient_privilege then
    if sqlerrm not like '%row-level security%' then
      raise exception 'FAIL: a non-owner''s file was refused by something else than its policy: %', sqlerrm;
    end if;
  end;
  begin
    insert into storage.objects (bucket_id, name)
      values ('images', current_setting('t.owner') || '/x/display.webp');
    raise exception 'FAIL: a non-owner stored a file in the owner''s folder';
  exception when insufficient_privilege then
    if sqlerrm not like '%row-level security%' then
      raise exception 'FAIL: a non-owner''s file was refused by something else than its policy: %', sqlerrm;
    end if;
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
  i6 constant uuid := '00000000-0000-4000-8000-0000000000c6';
  folder text := current_setting('t.owner') || '/' || i1::text;
begin
  insert into public.images (id, note_id, mime, width, height, bytes, original_mime, original_bytes, original_name)
    values (i1, n, 'image/webp', 2560, 1440, 1000, 'image/jpeg', 5000, 'cat.jpg'),
           (i2, n, 'image/webp', 10, 10, 10, 'image/png', 20, null),
           ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000b2',
            'image/gif', 1, 1, 1, 'image/gif', 1, null),
           ('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000b3',
            'image/webp', 1, 1, 1, 'image/png', 1, null),
           ('00000000-0000-4000-8000-0000000000c5', '00000000-0000-4000-8000-0000000000b5',
            'image/webp', 1, 1, 1, 'image/png', 1, null),
           ('00000000-0000-4000-8000-0000000000c8', n, 'image/webp', 1, 1, 1, 'image/png', 1, null);
  insert into public.images (id, doc_id, mime, bytes, original_mime, original_bytes)
    values (i6, '00000000-0000-4000-8000-0000000000d1', 'image/webp', 1, 'image/png', 1);
  if (select missing_since from public.images where id = i1) is not null
     or (select missing_since from public.images where id = i2) is null
     or (select missing_since from public.images where id = i6) is not null then
    raise exception 'FAIL: missing_since on insert does not follow the body';
  end if;
  if (select count(*) from public.images where gone_at is null and id::text like '00000000-0000-4000-8000-%') <> 7 then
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

  -- removing the token stamps missing_since; Undo clears it (a note, then a doc)
  update public.notes set body = 'zzimgbody' where id = n;
  if (select missing_since from public.images where id = i1) is null then
    raise exception 'FAIL: removing the token did not stamp missing_since';
  end if;
  update public.notes
     set body = E'zzimgbody\n![zzimgcap words](cache-image:00000000-0000-4000-8000-0000000000c1)' where id = n;
  if (select missing_since from public.images where id = i1) is not null then
    raise exception 'FAIL: Undo did not clear missing_since';
  end if;
  update public.docs set body = 'doc text' where id = '00000000-0000-4000-8000-0000000000d1';
  if (select missing_since from public.images where id = i6) is null then
    raise exception 'FAIL: removing the token from a doc did not stamp missing_since';
  end if;
  update public.docs set body = E'doc text\n![](cache-image:00000000-0000-4000-8000-0000000000c6)'
   where id = '00000000-0000-4000-8000-0000000000d1';
  if (select missing_since from public.images where id = i6) is not null then
    raise exception 'FAIL: Undo in a doc did not clear missing_since';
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
  exception when insufficient_privilege then
    if sqlerrm not like '%row-level security%' then
      raise exception 'FAIL: the owner''s stray file was refused by something else than its policy: %', sqlerrm;
    end if;
  end;
end $$;

-- Anyone who is not the owner, now that the owner has rows and files ----------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.other'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
select set_config('request.jwt.claim.sub', current_setting('t.other'), true);

do $$
declare
  n bigint;
begin
  if exists (select 1 from public.images) then
    raise exception 'FAIL: a non-owner sees image rows';
  end if;
  delete from public.images;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FAIL: a non-owner deleted image rows';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'images') then
    raise exception 'FAIL: a non-owner sees the owner''s files';
  end if;
  begin
    update storage.objects set name = name || '.x' where bucket_id = 'images';
    get diagnostics n = row_count;
    if n <> 0 then
      raise exception 'FAIL: a non-owner renamed the owner''s files';
    end if;
  exception when insufficient_privilege then
    raise notice 'storage refused the update itself (%): checked below that the files are still there', sqlerrm;
  end;
  begin
    -- newer storage versions refuse any direct delete with a trigger; that is not the policy
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'images';
    get diagnostics n = row_count;
    if n <> 0 then
      raise exception 'FAIL: a non-owner deleted the owner''s files';
    end if;
  exception when others then
    if sqlerrm like 'FAIL:%' then
      raise;
    end if;
    raise notice 'storage refused the delete itself (%): checked below that the files are still there', sqlerrm;
  end;
end $$;

reset role;
do $$
begin
  if (select count(*) from public.images where id::text like '00000000-0000-4000-8000-%') <> 7
     or (select count(*) from storage.objects
          where bucket_id = 'images'
            and name like current_setting('t.owner') || '/00000000-0000-4000-8000-0000000000c1/%') <> 2 then
    raise exception 'FAIL: rows or files went after a non-owner tried';
  end if;
end $$;

-- Anon ------------------------------------------------------------------------------------------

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

-- Gone: purge, delete forever, moves to another body, grace and revive, then the clean-up ----------

reset role;
update public.images set missing_since = now() - interval '31 days'
 where id in ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c8');

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.owner'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
select set_config('request.jwt.claim.sub', current_setting('t.owner'), true);

do $$
declare
  gone uuid[];
  n bigint;
begin
  perform public.purge_trash();
  delete from public.notes where id in ('00000000-0000-4000-8000-0000000000b3',
                                        '00000000-0000-4000-8000-0000000000b5');
  select array_agg(id order by id) into gone from public.images where gone_at is not null and id::text like '00000000-0000-4000-8000-%';
  if gone is distinct from array['00000000-0000-4000-8000-0000000000c2',
                                 '00000000-0000-4000-8000-0000000000c3',
                                 '00000000-0000-4000-8000-0000000000c4']::uuid[] then
    raise exception 'FAIL: gone images are %', gone;
  end if;
  if (select note_id from public.images where id = '00000000-0000-4000-8000-0000000000c3') is not null then
    raise exception 'FAIL: a purged note left its id on the image';
  end if;

  -- copied tokens keep an image alive: it moves to the body that holds it
  if (select doc_id is distinct from '00000000-0000-4000-8000-0000000000d2' or note_id is not null
             or missing_since is not null
        from public.images where id = '00000000-0000-4000-8000-0000000000c5') then
    raise exception 'FAIL: deleting the note did not move its image to the doc that holds the token';
  end if;
  if (select note_id is distinct from '00000000-0000-4000-8000-0000000000b6' or missing_since is not null
        from public.images where id = '00000000-0000-4000-8000-0000000000c8') then
    raise exception 'FAIL: purge did not move a missing image to the note that holds the token';
  end if;

  -- within the grace nothing can be deleted
  delete from public.images where gone_at is not null and id::text like '00000000-0000-4000-8000-%';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FAIL: a row gone less than 7 days ago was deleted';
  end if;

  -- revive: a note recreated by a device that was offline, and a token back in a live body
  insert into public.notes (id, title, body)
    values ('00000000-0000-4000-8000-0000000000b3', 'g', '![](cache-image:00000000-0000-4000-8000-0000000000c4)');
  if (select gone_at is not null or note_id is distinct from '00000000-0000-4000-8000-0000000000b3'
        from public.images where id = '00000000-0000-4000-8000-0000000000c4') then
    raise exception 'FAIL: a recreated note did not bring its image back';
  end if;
  update public.notes
     set body = body || E'\n![](cache-image:00000000-0000-4000-8000-0000000000c3)'
   where id = '00000000-0000-4000-8000-0000000000b1';
  if (select gone_at is not null or note_id is distinct from '00000000-0000-4000-8000-0000000000b1'
             or missing_since is not null
        from public.images where id = '00000000-0000-4000-8000-0000000000c3') then
    raise exception 'FAIL: a token back in a body (a resolved conflict) did not bring its image back';
  end if;
end $$;

-- c2 has been gone for 8 days: past the grace (as postgres, which owns the table)
reset role;
alter table public.images disable trigger images_stamp;
update public.images set gone_at = now() - interval '8 days'
 where id = '00000000-0000-4000-8000-0000000000c2';
alter table public.images enable trigger images_stamp;

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.owner'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
select set_config('request.jwt.claim.sub', current_setting('t.owner'), true);

do $$
declare
  n bigint;
begin
  -- too late to come back: the token shows a missing image
  update public.notes
     set body = body || E'\n![](cache-image:00000000-0000-4000-8000-0000000000c2)'
   where id = '00000000-0000-4000-8000-0000000000b1';
  if (select gone_at is null from public.images where id = '00000000-0000-4000-8000-0000000000c2') then
    raise exception 'FAIL: an image gone past the grace came back';
  end if;
  -- the client's clean-up: files first (the storage API), then the rows it may delete
  delete from public.images where gone_at is not null and id::text like '00000000-0000-4000-8000-%';
  get diagnostics n = row_count;
  if n <> 1 or exists (select 1 from public.images where id = '00000000-0000-4000-8000-0000000000c2') then
    raise exception 'FAIL: deleting rows gone past the grace';
  end if;
  if (select count(*) from public.images where id::text like '00000000-0000-4000-8000-%') <> 6 then
    raise exception 'FAIL: the clean-up took live images';
  end if;
end $$;

rollback;
