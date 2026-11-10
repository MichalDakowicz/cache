-- Link titles: the page title of a URL, fetched once by the owner's own server and kept here.
--
-- The link-title edge function looks a URL up here first and only fetches it when it is missing.
-- Only the URL and its title are stored: no page content, no response headers. Title is null when
-- the page had none or could not be fetched. Owner only, like every other table.

create table if not exists public.link_titles (
  url text primary key check (length(url) between 1 and 2048),
  title text check (title is null or length(title) <= 300),
  fetched_at timestamptz not null default now()
);

alter table public.link_titles enable row level security;

drop policy if exists owner_all on public.link_titles;
create policy owner_all on public.link_titles for all to authenticated
  using ((select public.cache_is_owner()))
  with check ((select public.cache_is_owner()));

revoke all on public.link_titles from anon, public;
grant select, insert, update, delete on public.link_titles to authenticated;
