-- Per-device settings mirrored on the device's row (the device is the source of truth):
--   lock_after_minutes     idle lock, 0 = Never
--   secrets_open_minutes   how long secrets stay open after unlocking
--   clipboard_clear_seconds  how long a copied secret stays on the clipboard
--   offline_limit_days     secrets ask for the password after this long offline, 0 = Never

alter table public.devices add column if not exists lock_after_minutes int not null default 15;
alter table public.devices add column if not exists secrets_open_minutes int not null default 5;
alter table public.devices add column if not exists clipboard_clear_seconds int not null default 30;
alter table public.devices add column if not exists offline_limit_days int not null default 7;

alter table public.devices drop constraint if exists devices_lock_after_minutes_check;
alter table public.devices add constraint devices_lock_after_minutes_check
  check (lock_after_minutes in (0, 5, 15, 60));
alter table public.devices drop constraint if exists devices_secrets_open_minutes_check;
alter table public.devices add constraint devices_secrets_open_minutes_check
  check (secrets_open_minutes in (1, 5, 15));
alter table public.devices drop constraint if exists devices_clipboard_clear_seconds_check;
alter table public.devices add constraint devices_clipboard_clear_seconds_check
  check (clipboard_clear_seconds in (15, 30, 60));
alter table public.devices drop constraint if exists devices_offline_limit_days_check;
alter table public.devices add constraint devices_offline_limit_days_check
  check (offline_limit_days in (0, 3, 7, 14));

-- Same column-level grants as the hardening migration, plus the four new columns. last_seen,
-- session_id and revoked_at stay out of reach. RLS is unchanged; device_heartbeat returns d.*,
-- so it picks the new columns up without being redefined.
revoke update, insert on public.devices from authenticated;
grant insert (id, name, open_policy, secrets_policy, password_interval_days,
              lock_after_minutes, secrets_open_minutes, clipboard_clear_seconds, offline_limit_days)
  on public.devices to authenticated;
grant update (name, open_policy, secrets_policy, password_interval_days,
              lock_after_minutes, secrets_open_minutes, clipboard_clear_seconds, offline_limit_days)
  on public.devices to authenticated;
