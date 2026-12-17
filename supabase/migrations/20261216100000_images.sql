-- Images in notes and docs.
--
-- 1. public.images: one row per image, id made by the client (the storage path holds it). Exactly
--    one parent (note_id or doc_id) while the image is live. No owner column: one instance = one
--    owner, and the policies use cache_is_owner() like every other table. mime is generic so videos
--    can join later. Columns a client may write: the insert grant below; nothing is updated by a
--    client, rows are deleted only once gone (see 4).
-- 2. Storage: the private bucket `images` (25 MB per object; png, jpeg, webp, gif, avif, heic, heif
--    only, the list checkImageInput takes; never svg). Objects live at
--    <owner uid>/<image id>/display.<ext> and <owner uid>/<image id>/original.<ext>; only the owner
--    reaches them, and only under their own uid folder. Nothing for anon. Policies on
--    storage.objects need its owner: see the storage part for the role this migration runs as.
-- 3. The body token (`![caption](cache-image:<uuid> …)`, alone on its line) is the source of truth
--    for placement. Full-text search reads it as its caption: notes.fts / docs.fts are redefined
--    through image_captions(), and search_all's snippet uses it too. Embeddings are made by the ai
--    function, which strips tokens itself (supabase/functions/_shared/imageTokens.ts); IMAGE_LINE
--    there and the pattern in image_captions() must stay the same.
-- 4. Gone images. An image lives while any note or doc body (trash included) holds its token. A
--    row is never deleted with its parent, so its files are never lost track of:
--    - the parent FKs are `on delete set null`, and a BEFORE UPDATE trigger acts the moment both
--      parents are null: if another note or doc body holds the token (pasted, duplicated, Save as
--      note) the image moves there; otherwise gone_at is stamped. Any delete of a note or doc does
--      this (purge_trash, delete forever, the keepalive delete), and the check allows a parentless
--      row only once it is gone.
--    - missing_since: stamped when the parent's body stops holding the image's token, cleared when
--      it comes back (Undo). purge_trash() lets go of the parent of images missing for 30 days,
--      which moves or marks them as above.
--    - For 7 days a gone image comes back when a note or doc is written with its token (a note
--      recreated by a device that was offline, a resolved conflict): it is re-parented there.
--    The client lists rows gone for longer than that (it waits 8 days, a day for clocks), removes
--    their storage objects, then deletes the rows; the delete policy only allows rows gone for 7
--    days. After that, gone is final: a token that comes back shows a missing image.
-- 5. Realtime publication gets images.

-- 3. Captions for search -------------------------------------------------------------------------

-- 'n': ^ and $ match at line breaks and [^…] never crosses one. Escaped characters in a caption
-- keep their backslash here; search ignores it.
create function public.image_captions(body text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(
    body,
    '^[ \t]*!\[((?:[^\\\]]|\\.)*)\]\(cache-image:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?: "(?:header|attachment)")?\)[ \t]*\r?$',
    '\1',
    'gn');
$$;

alter table public.notes drop column fts;
alter table public.notes add column fts tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(public.image_captions(body), '')), 'B')
) stored;
create index notes_fts_idx on public.notes using gin (fts);

alter table public.docs drop column fts;
alter table public.docs add column fts tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(public.image_captions(body), '')), 'B')
) stored;
create index docs_fts_idx on public.docs using gin (fts);

-- 1. The table -------------------------------------------------------------------------------------

create table public.images (
  id uuid primary key,
  note_id uuid references public.notes (id) on delete set null,
  doc_id uuid references public.docs (id) on delete set null,
  mime text not null check (char_length(mime) between 1 and 100),
  width int check (width > 0),
  height int check (height > 0),
  bytes bigint not null check (bytes >= 0),
  original_mime text not null check (char_length(original_mime) between 1 and 100),
  original_bytes bigint not null check (original_bytes >= 0),
  original_name text check (char_length(original_name) <= 255),
  missing_since timestamptz,
  gone_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint images_one_parent check (note_id is null or doc_id is null),
  constraint images_parent_while_live check (gone_at is not null or note_id is not null or doc_id is not null)
);
create index images_note_idx on public.images (note_id);
create index images_doc_idx on public.images (doc_id);
create index images_gone_idx on public.images (gone_at) where gone_at is not null;

create trigger set_updated_at before update on public.images
  for each row execute function public.set_updated_at();

-- The token of this image is in this body (ids are written lowercase; a typed one may not be).
create function public.image_in_body(p_id uuid, p_body text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select strpos(lower(coalesce(p_body, '')), 'cache-image:' || p_id::text) > 0;
$$;

-- Server-owned columns: missing_since from the parent's body; gone_at once the image has no parent
-- and no other note or doc body holds its token (then it moves there instead). A parent set again
-- (images_follow_body's revive) clears gone_at. Only server functions change parents: clients have
-- no update grant. The body scan runs only when an image loses its parent, which is rare.
create function public.images_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_body text;
  v_note uuid;
  v_doc uuid;
begin
  if tg_op = 'INSERT' then
    new.gone_at := null;
    if new.note_id is not null then
      select n.body into v_body from public.notes n where n.id = new.note_id;
    else
      select d.body into v_body from public.docs d where d.id = new.doc_id;
    end if;
    new.missing_since := case when public.image_in_body(new.id, v_body) then null else now() end;
    return new;
  end if;
  if new.note_id is not null or new.doc_id is not null then
    new.gone_at := null;
    return new;
  end if;
  if old.gone_at is not null then
    new.gone_at := old.gone_at;
    return new;
  end if;
  -- rows deleted by the statement that got here are no longer visible: they are never picked
  select n.id into v_note from public.notes n
   where public.image_in_body(new.id, n.body)
   order by n.trashed_at nulls first, n.updated_at desc
   limit 1;
  if v_note is null then
    select d.id into v_doc from public.docs d
     where public.image_in_body(new.id, d.body)
     order by d.trashed_at nulls first, d.updated_at desc
     limit 1;
  end if;
  if v_note is not null or v_doc is not null then
    new.note_id := v_note;
    new.doc_id := v_doc;
    new.missing_since := null;
    new.gone_at := null;
  else
    new.gone_at := now();
  end if;
  return new;
end $$;

create trigger images_stamp before insert or update on public.images
  for each row execute function public.images_stamp();

-- A note or doc written with tokens brings back images gone within 7 days whose token it holds,
-- re-parented here (a note recreated by a device that was offline, a resolved conflict, a paste of
-- a gone image). Then a body edit stamps or clears missing_since on that item's live images; only
-- rows that change are written.
create function public.images_follow_body() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if strpos(lower(coalesce(new.body, '')), 'cache-image:') > 0 then
    update public.images i
       set note_id = case when tg_table_name = 'notes' then new.id end,
           doc_id = case when tg_table_name = 'docs' then new.id end,
           missing_since = null
     where i.gone_at > now() - interval '7 days'
       and public.image_in_body(i.id, new.body);
  end if;
  if tg_op = 'INSERT' then
    return null;
  end if;
  if tg_table_name = 'notes' then
    update public.images i
       set missing_since = case when public.image_in_body(i.id, new.body) then null else now() end
     where i.note_id = new.id and i.gone_at is null
       and (i.missing_since is null) <> public.image_in_body(i.id, new.body);
  else
    update public.images i
       set missing_since = case when public.image_in_body(i.id, new.body) then null else now() end
     where i.doc_id = new.id and i.gone_at is null
       and (i.missing_since is null) <> public.image_in_body(i.id, new.body);
  end if;
  return null;
end $$;

create trigger images_follow_body after update on public.notes
  for each row when (old.body is distinct from new.body)
  execute function public.images_follow_body();
create trigger images_follow_body after update on public.docs
  for each row when (old.body is distinct from new.body)
  execute function public.images_follow_body();
create trigger images_follow_body_insert after insert on public.notes
  for each row execute function public.images_follow_body();
create trigger images_follow_body_insert after insert on public.docs
  for each row execute function public.images_follow_body();

-- RLS, grants, realtime --------------------------------------------------------------------------

alter table public.images enable row level security;
revoke all on public.images from anon, public;
revoke insert, update, delete, truncate, trigger, references on public.images from authenticated;
grant select, delete on public.images to authenticated;
grant insert (id, note_id, doc_id, mime, width, height, bytes, original_mime, original_bytes,
              original_name)
  on public.images to authenticated;

create policy owner_select on public.images for select to authenticated
  using ((select public.cache_is_owner()));
create policy owner_insert on public.images for insert to authenticated
  with check ((select public.cache_is_owner()));
-- files first, then the row: a live row, or one that can still come back, is never deleted
create policy owner_delete_gone on public.images for delete to authenticated
  using ((select public.cache_is_owner()) and gone_at < now() - interval '7 days');

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'images'
  ) then
    alter publication supabase_realtime add table public.images;
  end if;
end $$;

-- 2. Storage ---------------------------------------------------------------------------------------
-- storage.buckets and storage.objects belong to the storage service's role (supabase_storage_admin
-- on a self-hosted Supabase), and only their owner may create policies on them. The role this
-- migration runs as must hold that role's rights: a superuser (supabase_admin), or a member of it.
-- A member without inherited rights takes the role for this part; anything else stops here with
-- the command that fixes it, before the policies are half made.

do $$
declare
  v_owner text := (select r.rolname from pg_class c join pg_roles r on r.oid = c.relowner
                    where c.oid = 'storage.objects'::regclass);
begin
  if pg_has_role(current_user, v_owner, 'USAGE') then
    return;
  end if;
  if pg_has_role(current_user, v_owner, 'MEMBER') then
    execute format('set role %I', v_owner);
    return;
  end if;
  raise exception 'storage.objects belongs to %, so % cannot create its policies', v_owner, current_user
    using errcode = '42501',
          hint = format('Run this migration as supabase_admin, or first run (as supabase_admin): grant %I to %I;',
                        v_owner, current_user);
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 26214400,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/heic',
              'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy cache_images_select on storage.objects for select to authenticated
  using (bucket_id = 'images'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.cache_is_owner()));
create policy cache_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.cache_is_owner()));
create policy cache_images_update on storage.objects for update to authenticated
  using (bucket_id = 'images'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.cache_is_owner()))
  with check (bucket_id = 'images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.cache_is_owner()));
create policy cache_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.cache_is_owner()));

-- back to the migration's own role, if the block above took the storage one
reset role;

-- 4. Purge ------------------------------------------------------------------------------------------
-- Same as 20261110200000_vault_trash_history.sql, plus: images missing from their body for 30 days
-- let go of their parent, which moves them to another body that holds their token or marks them
-- gone (images_stamp). Deleting notes and docs does the same through the FK (see 4 above). The
-- count is still the notes, docs and secrets that went.

create or replace function public.purge_trash() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_notes integer;
  v_docs integer;
  v_vault integer;
  v_projects integer;
  v_files integer;
begin
  if not (select public.cache_is_owner()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.images set note_id = null, doc_id = null
   where gone_at is null and missing_since < now() - interval '30 days';
  with gone as (
    delete from public.notes where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_notes from gone;
  with gone as (
    delete from public.docs where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_docs from gone;
  with gone as (
    delete from public.vault_items where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_vault from gone;
  with gone as (
    delete from public.env_projects where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_projects from gone;
  with gone as (
    delete from public.env_files where trashed_at < now() - interval '30 days' returning 1
  ) select count(*) into v_files from gone;
  return v_notes + v_docs + v_vault + v_projects + v_files;
end $$;

-- 3. search_all: snippets read tokens as captions -------------------------------------------------
-- Same as 20261119100000_workspaces.sql except the ts_headline input.

create or replace function public.search_all(
  q text,
  lim int default 20,
  qvec extensions.vector(768) default null,
  p_workspace uuid default null
)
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
      from public.notes n
     where n.trashed_at is null and (p_workspace is null or n.workspace_id = p_workspace)
    union all
    select 'doc'::text, d.id, d.title, d.body, d.updated_at, false, d.fts, d.ai_excluded
      from public.docs d
     where d.trashed_at is null and (p_workspace is null or d.workspace_id = p_workspace)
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
             'simple', public.image_captions(b.body), query.tsq,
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

-- Execute rights ------------------------------------------------------------------------------------
-- image_captions runs in the fts expression on every insert and update, so the owner's role keeps it.

revoke execute on function public.image_captions(text) from anon, public;
revoke execute on function public.image_in_body(uuid, text) from anon, authenticated, public;
revoke execute on function public.images_stamp() from anon, authenticated, public;
revoke execute on function public.images_follow_body() from anon, authenticated, public;
revoke execute on function public.purge_trash() from anon, public;
revoke execute on function public.search_all(text, int, extensions.vector, uuid) from anon, public;
grant execute on function public.image_captions(text) to authenticated;
grant execute on function public.purge_trash() to authenticated;
grant execute on function public.search_all(text, int, extensions.vector, uuid) to authenticated;

notify pgrst, 'reload schema';
