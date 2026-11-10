-- Vault and envs get a 30-day trash, and old passwords get their own ciphertext-only table.
--
-- 1. trashed_at on vault_items, env_projects and env_files, stamped by the server clock with the
--    same trigger notes and docs use. Keys (env_entries) have no trash: deleting one is a
--    client-side Undo.
-- 2. vault_history: every row is a sealed previous password of one login. Ciphertext only; it goes
--    away with its item (cascade).
-- 3. purge_trash() also removes vault items, env projects and env files trashed over 30 days ago.
--
-- Secrets stay out of search_all and embeddings, and the realtime publication is unchanged: it
-- holds notes, docs, note_tags, doc_tags and devices only, no secret table.

-- 1. Trash ----------------------------------------------------------------------------------------

alter table public.vault_items add column if not exists trashed_at timestamptz;
alter table public.env_projects add column if not exists trashed_at timestamptz;
alter table public.env_files add column if not exists trashed_at timestamptz;

create index if not exists vault_items_trashed_idx on public.vault_items (trashed_at)
  where trashed_at is not null;
create index if not exists env_projects_trashed_idx on public.env_projects (trashed_at)
  where trashed_at is not null;
create index if not exists env_files_trashed_idx on public.env_files (trashed_at)
  where trashed_at is not null;

do $$
declare t text;
begin
  foreach t in array array['vault_items', 'env_projects', 'env_files']
  loop
    execute format('drop trigger if exists stamp_trashed_at on public.%I', t);
    execute format('create trigger stamp_trashed_at before insert or update on public.%I
                    for each row execute function public.stamp_trashed_at()', t);
  end loop;
end $$;

-- 2. Password history ---------------------------------------------------------------------------

create table if not exists public.vault_history (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.vault_items (id) on delete cascade,
  ciphertext bytea not null,
  nonce bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists vault_history_item_idx on public.vault_history (item_id, created_at desc);

alter table public.vault_history enable row level security;
revoke all on public.vault_history from anon, public;
grant select, insert, update, delete on public.vault_history to authenticated;
drop policy if exists owner_all on public.vault_history;
create policy owner_all on public.vault_history for all to authenticated
  using ((select public.cache_is_owner()))
  with check ((select public.cache_is_owner()));

-- 3. Purge ----------------------------------------------------------------------------------------
-- Deletes everything trashed more than 30 days ago; returns how many rows went. Deleting a
-- project or item cascades to its files, keys and history, which are not counted.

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

revoke execute on function public.purge_trash() from anon, public;
grant execute on function public.purge_trash() to authenticated;
