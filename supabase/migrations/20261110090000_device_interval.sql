-- Password re-ask interval: NULL means automatic (14 days on devices used often, 5 on rarely used
-- ones, decided on the device); 14 joins day / 3 days / week. Existing rows keep their values.

do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.devices'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%password_interval_days%'
  loop
    execute format('alter table public.devices drop constraint %I', c);
  end loop;
end $$;

alter table public.devices
  alter column password_interval_days drop not null,
  alter column password_interval_days set default null,
  add constraint devices_password_interval_days_check
    check (password_interval_days is null or password_interval_days in (1, 3, 7, 14));
