-- A device removed while it was closed or asleep has no session left to ask with: the revoke
-- deleted it. This lets such a device (and only a yes/no) learn that its own row was revoked, so
-- it can drop its local copy. The id is a random uuid only that device holds; nothing but a
-- boolean ever comes back.

create or replace function public.device_revoked(p_device uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.devices where id = p_device and revoked_at is not null
  );
$$;

revoke all on function public.device_revoked(uuid) from public;
grant execute on function public.device_revoked(uuid) to anon, authenticated;
