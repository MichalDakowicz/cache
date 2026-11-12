-- AI unit 4 (Tools / MCP): the owner's MCP servers, which of them a chat uses, the tool steps a
-- turn shows again, and the approvals a paused run waits on.
--
-- Tokens are ciphertext sealed on the device with the vault data key; the server never holds a
-- plaintext token (the `ai` function receives one per request and keeps it in memory only).
-- ai_tool_pending is written only by the `ai` function with the service role; the owner may read
-- everything but `state` and may delete a row (that is how a follow-up, Try again or Stop denies).

-- Servers ---------------------------------------------------------------------------------------

create table if not exists public.ai_mcp_servers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
    check (char_length(name) between 1 and 40 and name ~ '^[A-Za-z0-9][A-Za-z0-9_.-]*$'),
  url text not null check (char_length(url) <= 2048 and url ~ '^https?://'),
  token_ciphertext bytea check (token_ciphertext is null or octet_length(token_ciphertext) <= 8192),
  token_nonce bytea check (token_nonce is null or octet_length(token_nonce) <= 64),
  -- [{ name, description, readOnly }]: the list as last seen, for Settings and the chip.
  tools jsonb not null default '[]'
    check (jsonb_typeof(tools) = 'array' and pg_column_size(tools) <= 65536),
  -- { "<tool>": "ask" | "auto" }
  overrides jsonb not null default '{}'
    check (jsonb_typeof(overrides) = 'object' and pg_column_size(overrides) <= 16384),
  -- "On for new chats".
  on_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((token_ciphertext is null) = (token_nonce is null))
);

drop trigger if exists set_updated_at on public.ai_mcp_servers;
create trigger set_updated_at before update on public.ai_mcp_servers
  for each row execute function public.set_updated_at();

-- Chats and turns -------------------------------------------------------------------------------

-- The servers switched on in this chat; an id of a removed server is ignored.
alter table public.ai_chats
  add column if not exists tools uuid[] not null default '{}';

-- 'waiting': the run is paused on an approval.
alter table public.ai_turns drop constraint if exists ai_turns_state_check;
alter table public.ai_turns
  add constraint ai_turns_state_check check (state in ('done', 'stopped', 'failed', 'waiting'));

-- The tool steps of a turn (name, arguments, state, summary), for redrawing them.
alter table public.ai_turns
  add column if not exists tools jsonb
    check (tools is null or (jsonb_typeof(tools) = 'array' and pg_column_size(tools) <= 32768));

-- Approvals --------------------------------------------------------------------------------------

create table if not exists public.ai_tool_pending (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.ai_chats (id) on delete cascade,
  position int not null,
  server_id uuid not null references public.ai_mcp_servers (id) on delete cascade,
  server text not null,
  tool text not null,
  arguments jsonb not null check (pg_column_size(arguments) <= 16384),
  -- What the function needs to go on after the decision. Never readable by the app, never a token.
  state jsonb not null check (pg_column_size(state) <= 524288),
  created_at timestamptz not null default now(),
  unique (chat_id, position)
);

do $$
begin
  execute 'alter table public.ai_mcp_servers enable row level security';
  execute 'drop policy if exists owner_all on public.ai_mcp_servers';
  execute 'create policy owner_all on public.ai_mcp_servers for all to authenticated
           using ((select public.cache_is_owner()))
           with check ((select public.cache_is_owner()))';
  execute 'revoke all on public.ai_mcp_servers from anon, public';
  execute 'grant select, insert, update, delete on public.ai_mcp_servers to authenticated';
  execute 'revoke truncate, trigger, references on public.ai_mcp_servers from anon, authenticated';

  execute 'alter table public.ai_tool_pending enable row level security';
  execute 'drop policy if exists owner_select on public.ai_tool_pending';
  execute 'drop policy if exists owner_delete on public.ai_tool_pending';
  execute 'create policy owner_select on public.ai_tool_pending for select to authenticated
           using ((select public.cache_is_owner()))';
  execute 'create policy owner_delete on public.ai_tool_pending for delete to authenticated
           using ((select public.cache_is_owner()))';
  execute 'revoke all on public.ai_tool_pending from anon, authenticated, public';
  execute 'grant select (id, chat_id, position, server, tool, arguments, created_at)
           on public.ai_tool_pending to authenticated';
  execute 'grant delete on public.ai_tool_pending to authenticated';
  execute 'grant select, insert, delete on public.ai_tool_pending to service_role';
end $$;

notify pgrst, 'reload schema';
