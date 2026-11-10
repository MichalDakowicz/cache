-- Clients only ever select, insert, update and delete through PostgREST, under RLS.
--
-- Supabase's default privileges also hand anon and authenticated TRUNCATE, TRIGGER and REFERENCES
-- on every public table. TRUNCATE ignores RLS, so none of these belong to a client role. Revoked
-- on every existing table, and on tables that migrations (run as postgres) create later.

revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;
