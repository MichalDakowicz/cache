-- AI unit 5 (Offline AI): which answers were written on the owner's own computer.
--
-- No table, policy or grant changes: ai_turns already grants the owner's role what it needs
-- table-wide, so the new column comes with the same grants and the owner-only row security applies
-- to it as before.

-- True when the turn was answered by the Ollama on the owner's computer while the server was
-- away, and pushed here afterwards. The `ai` function never sets it: its turns are false.
-- Kept so "Answered on this computer" shows again when the chat is reopened, on any device.
alter table public.ai_turns add column if not exists local boolean not null default false;

notify pgrst, 'reload schema';
