-- Cache schema. One owner per instance; every table is RLS-locked to `authenticated`.
-- Secrets (vault, envs) only ever exist here as ciphertext.

create extension if not exists vector with schema extensions;

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Single owner: refuse a second auth user even if sign-ups are re-enabled by mistake.
create function public.enforce_single_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'this instance already has an owner';
  end if;
  return new;
end $$;

create trigger single_owner before insert on auth.users
  for each row execute function public.enforce_single_owner();

-- Notes ----------------------------------------------------------------------

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null default '',
  kind text not null default 'text' check (kind in ('text', 'checklist', 'link')),
  source_url text,
  pinned boolean not null default false,
  tint text check (tint in ('sand', 'sage', 'slate', 'clay', 'mist')),
  remind_at timestamptz,
  archived_at timestamptz,
  trashed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(body, '')), 'B')
  ) stored
);
create index notes_fts_idx on public.notes using gin (fts);
create index notes_list_idx on public.notes (pinned desc, updated_at desc) where trashed_at is null;
create index notes_trashed_idx on public.notes (trashed_at) where trashed_at is not null;

-- Docs -----------------------------------------------------------------------

create table public.docs (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null default '',
  from_note_id uuid references public.notes (id) on delete set null,
  trashed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(body, '')), 'B')
  ) stored
);
create index docs_fts_idx on public.docs using gin (fts);
create index docs_list_idx on public.docs (updated_at desc) where trashed_at is null;
create index docs_from_note_idx on public.docs (from_note_id);

-- Tags -----------------------------------------------------------------------

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = lower(name) and length(name) > 0),
  created_at timestamptz not null default now(),
  unique (name)
);

create table public.note_tags (
  note_id uuid not null references public.notes (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (note_id, tag_id)
);
create index note_tags_tag_idx on public.note_tags (tag_id);

create table public.doc_tags (
  doc_id uuid not null references public.docs (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (doc_id, tag_id)
);
create index doc_tags_tag_idx on public.doc_tags (tag_id);

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  filter jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Secrets: ciphertext only ----------------------------------------------------
-- Everything, names included, is sealed client-side with the data key.

create table public.vault_items (
  id uuid primary key default gen_random_uuid(),
  ciphertext bytea not null,
  nonce bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.env_projects (
  id uuid primary key default gen_random_uuid(),
  ciphertext bytea not null,
  nonce bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.env_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.env_projects (id) on delete cascade,
  ciphertext bytea not null,
  nonce bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index env_files_project_idx on public.env_files (project_id);

create table public.env_entries (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.env_files (id) on delete cascade,
  ciphertext bytea not null,
  nonce bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index env_entries_file_idx on public.env_entries (file_id);

-- One row: the random data key wrapped by the password-derived (Argon2id) key.
create table public.key_wrap (
  id boolean primary key default true check (id),
  wrapped_key bytea not null,
  nonce bytea not null,
  kdf text not null default 'argon2id',
  kdf_salt bytea not null,
  kdf_params jsonb not null,
  updated_at timestamptz not null default now()
);

-- Devices --------------------------------------------------------------------

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  open_policy text not null default 'password' check (open_policy in ('none', 'password', 'biometric')),
  secrets_policy text not null default 'password' check (secrets_policy in ('none', 'password', 'biometric')),
  password_interval_days int not null default 3 check (password_interval_days in (1, 3, 7)),
  last_seen timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Embeddings: notes and docs only, never secrets -------------------------------

create table public.embeddings (
  id uuid primary key default gen_random_uuid(),
  note_id uuid references public.notes (id) on delete cascade,
  doc_id uuid references public.docs (id) on delete cascade,
  chunk int not null default 0,
  content_hash text not null,
  model text not null,
  embedding extensions.vector(768) not null,
  created_at timestamptz not null default now(),
  check ((note_id is null) <> (doc_id is null)),
  unique nulls not distinct (note_id, doc_id, chunk)
);
create index embeddings_vec_idx on public.embeddings using hnsw (embedding extensions.vector_cosine_ops);

-- updated_at triggers --------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['notes', 'docs', 'saved_views', 'vault_items', 'env_projects',
                           'env_files', 'env_entries', 'key_wrap', 'devices']
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- RLS: authenticated only, no anon access -------------------------------------

do $$
declare t text;
begin
  foreach t in array array['notes', 'docs', 'tags', 'note_tags', 'doc_tags', 'saved_views',
                           'vault_items', 'env_projects', 'env_files', 'env_entries',
                           'key_wrap', 'devices', 'embeddings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated
                    using (true) with check (true)', t);
  end loop;
end $$;

revoke execute on function public.set_updated_at() from anon, public;
revoke execute on function public.enforce_single_owner() from anon, public;
