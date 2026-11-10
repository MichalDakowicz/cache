-- Device sessions: one auth session belongs to at most one live device row.
--
-- 1. device_heartbeat(), owner branch: before recording the caller's session on its device, any
--    other live row holding that same session lets go of it. A browser that registers a fresh
--    device id after a remote sign-out therefore never leaves two live rows on one session.
-- 2. revoke_device(): if another live row still holds the revoked row's session, the session is
--    not deleted (that would sign the other device out); the revoked row just lets go of it.
-- 3. device_heartbeat(), non-owner branch: a caller that is not the owner and finds no revoked
--    row of its own is signed out; it gets an error (42501) instead of an empty answer, which
--    the client treats as "this session is no longer valid" rather than "device missing".
-- Same grants as before.

create or replace function public.device_heartbeat(p_device uuid)
returns setof public.devices
language plpgsql security definer set search_path = '' as $$
declare
  v_sid uuid := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
begin
  if (select public.cache_is_owner()) then
    -- only when this device is live: a stale, revoked id must not unseat the live row
    if v_sid is not null and exists (
      select 1 from public.devices where id = p_device and revoked_at is null
    ) then
      update public.devices set session_id = null
       where session_id = v_sid and id <> p_device and revoked_at is null;
    end if;
    update public.devices
       set last_seen = now(), session_id = v_sid
     where id = p_device and revoked_at is null;
    return query select d.* from public.devices d where d.id = p_device;
  else
    if v_sid is not null then
      return query
        select d.* from public.devices d
         where d.id = p_device and d.revoked_at is not null and d.session_id = v_sid;
      if found then
        return;
      end if;
    end if;
    raise exception 'signed out' using errcode = '42501';
  end if;
end $$;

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
    if exists (
      select 1 from public.devices where session_id = v_sid and revoked_at is null
    ) then
      update public.devices set session_id = null where id = p_device;
      return;
    end if;
    delete from auth.refresh_tokens where session_id = v_sid;
    delete from auth.sessions where id = v_sid;
  end if;
end $$;

revoke execute on function public.device_heartbeat(uuid) from anon, public;
revoke execute on function public.revoke_device(uuid) from anon, public;
grant execute on function public.device_heartbeat(uuid) to authenticated;
grant execute on function public.revoke_device(uuid) to authenticated;
