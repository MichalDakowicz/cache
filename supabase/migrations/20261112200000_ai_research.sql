-- AI unit 3 (Research): the web switch and what a research turn needs to be redrawn.
--
-- No table, policy or grant changes: the three tables already grant the owner's role what it needs
-- table-wide, so new columns come with the same grants and the owner-only row security applies to
-- them as before. Page text is never stored; `research` holds only the steps' facts.

-- The default for new chats (Settings → AI "Web access"). Off until the owner turns it on.
alter table public.ai_settings add column if not exists web boolean not null default false;

-- Whether this chat has web access on (the chip's switch).
alter table public.ai_chats add column if not exists web boolean not null default false;

alter table public.ai_turns
  add column if not exists mode text not null default 'ask' check (mode in ('ask', 'research'));

-- { queries: text[], tried: int, read: int, hosts: text[], webOff: bool, searchFailed: bool }
alter table public.ai_turns
  add column if not exists research jsonb
    check (research is null or (jsonb_typeof(research) = 'object' and pg_column_size(research) <= 16384));

notify pgrst, 'reload schema';
