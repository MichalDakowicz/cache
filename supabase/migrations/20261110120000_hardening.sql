-- Hardening: server-enforced sign-out, owner-checked RLS, realtime, server-clock trash.
--
-- 1. devices.session_id: the auth session a device signed in with, written only by the device
--    itself through device_heartbeat(), never by a generic update.
-- 2. revoke_device(): sets revoked_at once and deletes that session, so its tokens stop working.
--    Revocation is one-way (trigger), and clients lose direct write access to revoked_at,
--    last_seen and session_id (column privileges), and to deleting device rows.
-- 3. cache_is_owner(): true only for the single owner, a non-anonymous JWT whose session is not
--    that of a revoked device. Every table's policy now requires it, so a revoked session is
--    refused straight away instead of when its access token expires.
-- 4. Realtime publication holds notes, docs, note_tags, doc_tags and devices (idempotent).
-- 5. Trash runs on the server clock: trashed_at is set by a trigger, and purge_trash() deletes
--    notes and docs trashed more than 30 days ago.
-- 6. devices.name is 1 to 40 characters; existing rows are trimmed or given 'Device' first.

-- 1. Session of each device ---------------------------------------------------------------

alter table public.devices add column if not exists session_id uuid;

-- 5/6 first part: make existing names comply before the check goes on ---------------------

update public.devices
   set name = coalesce(nullif(left(btrim(name), 40), ''), 'Device')
 where name is distinct from coalesce(nullif(left(btrim(name), 40), ''), 'Device');

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.devices'::regclass and conname = 'devices_name_length'
  ) then
    alter table public.devices
      add constraint devices_name_length check (char_length(name) between 1 and 40);
  end if;
end $$;

-- Revocation is one-way ---------------------------------------------------------------------

create or replace function public.devices_keep_revoked() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'a signed-out device stays signed out' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists devices_keep_revoked on public.devices;
create trigger devices_keep_revoked before update on public.devices
  for each row execute function public.devices_keep_revoked();

-- Clients may only change the name and policies of a device row. last_seen, session_id and
-- revoked_at go through the functions below; deleting a row would erase a revocation.
revoke update, insert, delete on public.devices from authenticated;
grant insert (id, name, open_policy, secrets_policy, password_interval_days)
  on public.devices to authenticated;
grant update (name, open_policy, secrets_policy, password_interval_days)
  on public.devices to authenticated;

-- 3. Owner check ----------------------------------------------------------------------------
-- Security definer so it can read auth.users and devices whatever the caller's RLS says.
-- Devices whose session_id is still null (rows from before this migration) count as live.

create or replace function public.cache_is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
     and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from auth.users u where u.id = (select auth.uid()))
     and not exists (select 1 from auth.users u where u.id <> (select auth.uid()))
     and not exists (
       select 1 from public.devices d
        where d.revoked_at is not null
          and d.session_id is not null
          and d.session_id = nullif((select auth.jwt() ->> 'session_id'), '')::uuid
     );
$$;

revoke execute on function public.cache_is_owner() from anon, public;
grant execute on function public.cache_is_owner() to authenticated;

-- 1/2. Device functions ----------------------------------------------------------------------

-- Marks the device seen and records the caller's session on it. Returns the row, revoked or not,
-- so a signed-out device finds out. A session that was itself revoked fails cache_is_owner(), but
-- may still read back its own revoked row (and nothing else) to learn that.
create or replace function public.device_heartbeat(p_device uuid)
returns setof public.devices
language plpgsql security definer set search_path = '' as $$
declare
  v_sid uuid := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
begin
  if (select public.cache_is_owner()) then
    update public.devices
       set last_seen = now(), session_id = v_sid
     where id = p_device and revoked_at is null;
    return query select d.* from public.devices d where d.id = p_device;
  elsif v_sid is not null then
    return query
      select d.* from public.devices d
       where d.id = p_device and d.revoked_at is not null and d.session_id = v_sid;
  end if;
end $$;

-- Signs a device out for good: revoked_at is set once and its session is deleted (refresh tokens
-- go with it). Revoking this very device is allowed for the leave flow, which then signs out
-- locally; that call tolerates the session already being gone.
create or replace function public.revoke_device(p_device uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sid uuid;
begin
  if not (select public.cache_is_owner()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.devices set revoked_at = now()
   where id = p_device and revoked_at is null
  returning session_id into v_sid;
  if not found then
    return;
  end if;
  if v_sid is not null then
    delete from auth.refresh_tokens where session_id = v_sid;
    delete from auth.sessions where id = v_sid;
  end if;
end $$;

revoke execute on function public.devices_keep_revoked() from anon, public;
revoke execute on function public.device_heartbeat(uuid) from anon, public;
revoke execute on function public.revoke_device(uuid) from anon, public;
grant execute on function public.device_heartbeat(uuid) to authenticated;
grant execute on function public.revoke_device(uuid) to authenticated;

-- 2. RLS on every table ----------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['notes', 'docs', 'tags', 'note_tags', 'doc_tags', 'saved_views',
                           'vault_items', 'env_projects', 'env_files', 'env_entries',
                           'key_wrap', 'devices', 'embeddings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated
                    using ((select public.cache_is_owner()))
                    with check ((select public.cache_is_owner()))', t);
  end loop;
end $$;

-- 4. Realtime ---------------------------------------------------------------------------------

do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['notes', 'docs', 'note_tags', 'doc_tags', 'devices']
  loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 5. Trash on the server clock ---------------------------------------------------------------
-- Entering the trash stamps now(); a row already in the trash keeps its original stamp.

create or replace function public.stamp_trashed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.trashed_at is not null then
    if tg_op = 'UPDATE' and old.trashed_at is not null then
      new.trashed_at := old.trashed_at;
    else
      new.trashed_at := now();
    end if;
  end if;
  return new;
end $$;

drop trigger if exists stamp_trashed_at on public.notes;
create trigger stamp_trashed_at before insert or update on public.notes
  for each row execute function public.stamp_trashed_at();

drop trigger if exists stamp_trashed_at on public.docs;
create trigger stamp_trashed_at before insert or update on public.docs
  for each row execute function public.stamp_trashed_at();

-- Deletes notes and docs trashed more than 30 days ago; returns how many went.
create or replace function public.purge_trash() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_notes integer;
  v_docs integer;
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
  return v_notes + v_docs;
end $$;

revoke execute on function public.stamp_trashed_at() from anon, public;
revoke execute on function public.purge_trash() from anon, public;
grant execute on function public.purge_trash() to authenticated;
