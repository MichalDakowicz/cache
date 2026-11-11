-- Sync: which device last changed a note's or doc's text, and live updates for the rest.
--
-- 1. notes.edited_by / docs.edited_by: the device whose session last wrote the title or body. A
--    trigger stamps it from the caller's auth session (devices.session_id), so a client can never
--    claim another device. Pin, tint, archive and trash leave it alone. Null when no live device
--    holds the session (or the writer is not a signed-in device); the conflict sheet then says
--    "the other device".
-- 2. Realtime: tags, vault and env tables join the publication so other devices see changes
--    without a reload. Secret rows carry ciphertext only; RLS still decides who receives them.

alter table public.notes add column edited_by uuid references public.devices (id) on delete set null;
alter table public.docs add column edited_by uuid references public.devices (id) on delete set null;

create function public.stamp_edited_by() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_sid uuid := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
begin
  if tg_op = 'UPDATE'
     and new.body is not distinct from old.body
     and new.title is not distinct from old.title then
    new.edited_by := old.edited_by;
    return new;
  end if;
  new.edited_by := (
    select d.id from public.devices d
     where v_sid is not null and d.session_id = v_sid and d.revoked_at is null
     limit 1
  );
  return new;
end $$;

revoke execute on function public.stamp_edited_by() from anon, authenticated, public;

create trigger stamp_edited_by before insert or update on public.notes
  for each row execute function public.stamp_edited_by();
create trigger stamp_edited_by before insert or update on public.docs
  for each row execute function public.stamp_edited_by();

do $$
declare
  t text;
begin
  foreach t in array array['tags', 'vault_items', 'vault_history', 'env_projects', 'env_files', 'env_entries']
  loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
