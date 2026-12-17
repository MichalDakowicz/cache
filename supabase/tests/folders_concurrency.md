# Folders: two-session checks

`folders_dryrun.sql` runs in one session, so it cannot show the lock order of
`20261217120000_folders.sql`. These steps can. Run them on a **throwaway** database that has every
migration applied (a local `supabase start`, never the Cache server), in two `psql` sessions, A
and B, both as `postgres`. `…c0e1` and the like stand for the full ids in the setup.

Before **each** case (and before a reverse run), run the cleanup and then the setup, so every case
starts from the same rows. Pass: every step finishes or waits as written, no `deadlock detected`,
and the check holds.

## Setup

```sql
insert into public.workspaces (id, name) values
  ('00000000-0000-0000-0000-00000000c0a1', 'Conc A');
insert into public.folders (id, workspace_id, parent_id, name) values
  ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0a1', null, 'P'),
  ('00000000-0000-0000-0000-00000000c0f2', '00000000-0000-0000-0000-00000000c0a1', null, 'Q'),
  ('00000000-0000-0000-0000-00000000c0f3', '00000000-0000-0000-0000-00000000c0a1',
   '00000000-0000-0000-0000-00000000c0f1', 'P sub');
insert into public.notes (id, title, body, folder_id) values
  ('00000000-0000-0000-0000-00000000c0e1', 'n', 'in P', '00000000-0000-0000-0000-00000000c0f1');
insert into public.docs (id, title, body, from_note_id, workspace_id) values
  ('00000000-0000-0000-0000-00000000c0d1', 'd', 'from n', '00000000-0000-0000-0000-00000000c0e1',
   '00000000-0000-0000-0000-00000000c0a1');
```

## Cleanup

```sql
drop trigger if exists scratch_wait on public.notes;
drop function if exists public.scratch_wait();
delete from public.docs where id = '00000000-0000-0000-0000-00000000c0d1';
delete from public.notes where id = '00000000-0000-0000-0000-00000000c0e1';
delete from public.folders where workspace_id = '00000000-0000-0000-0000-00000000c0a1'
   or id::text like '00000000-0000-0000-0000-00000000c0f%';
delete from public.workspaces where id = '00000000-0000-0000-0000-00000000c0a1';
```

## 1. Hard delete of a note vs a workspace delete

The old deadlock needs B to start while A holds the note row but has not yet reached the docs
update that clears `from_note_id`. A scratch-only trigger holds A at exactly that point (a BEFORE
ROW DELETE trigger runs after the row is locked):

```sql
create function public.scratch_wait() returns trigger language plpgsql as
  $$ begin perform pg_sleep(10); return old; end $$;
create trigger scratch_wait before delete on public.notes
  for each row execute function public.scratch_wait();
```

| Step | A | B |
|---|---|---|
| 1 | `begin; delete from public.notes where id = '…c0e1';` (sleeps 10 s) | |
| 2 | | within those 10 s: `begin; select public.delete_workspace('…c0a1', 'move');` (waits for A) |
| 3 | (finishes) `rollback;` | (goes on and finishes) |
| 4 | | `rollback;` |

Check: no deadlock. Without the shared lock on deletes, B takes the folders lock, then waits for
the note row; A wakes, its docs update waits for the folders lock: deadlock.

## 2. Moving a note between folders vs deleting its workspace

| Step | A | B |
|---|---|---|
| 1 | `begin; update public.notes set folder_id = '…c0f2' where id = '…c0e1';` | |
| 2 | | `begin; select public.delete_workspace('…c0a1', 'trash');` (waits for A) |
| 3 | `commit;` | (goes on: the note is trashed, still naming Q) |
| 4 | | check below, then `rollback;` |

Check in B: `select trashed_at is not null, folder_id from public.notes where id = '…c0e1';` gives
`true, …c0f2`.

## 3. Creating a subfolder vs deleting its parent

| Step | A | B |
|---|---|---|
| 1 | `begin; insert into public.folders (id, workspace_id, parent_id, name) values ('…c0f9', '…c0a1', '…c0f1', 'new');` | |
| 2 | | `begin; select public.delete_folder('…c0f1', 'trash');` (waits for A) |
| 3 | `commit;` | (goes on) |
| 4 | | check below, then `rollback;` |

Check in B: `select deleted_at is not null from public.folders where id = '…c0f9';` gives `true`.

Reverse run (cleanup and setup first, and a fresh id so nothing from the first run is in the way):

| Step | A | B |
|---|---|---|
| 1 | | `begin; select public.delete_folder('…c0f1', 'trash');` |
| 2 | `begin; insert into public.folders (id, workspace_id, parent_id, name) values ('…c0fa', '…c0a1', '…c0f1', 'new');` (waits for B) | |
| 3 | | `commit;` |
| 4 | (goes on) check below, then `rollback;` | |

Check in A: `select deleted_at is null and parent_id is null from public.folders where id = '…c0fa';`
gives `true` (it lands at the top, live).

## 4. Two moves that would make a cycle together

| Step | A | B |
|---|---|---|
| 1 | `begin; update public.folders set parent_id = '…c0f2' where id = '…c0f1';` | |
| 2 | | `begin; update public.folders set parent_id = '…c0f1' where id = '…c0f2';` (waits for A) |
| 3 | `commit;` | (fails: `a folder cannot go inside itself`, SQLSTATE 23514) |
| 4 | | `rollback;` |

## 5. Restoring a folder vs trashing its workspace

| Step | A | B |
|---|---|---|
| 0 | `select public.delete_folder('…c0f2', 'move');` (its own transaction, committed) | |
| 1 | `begin; select public.delete_workspace('…c0a1', 'trash');` | |
| 2 | | `begin; select public.restore_folder('…c0f2');` (waits for A) |
| 3 | `commit;` | (goes on: Q stays deleted, now with the workspace's deleted_at) |
| 4 | | `select public.restore_workspace('…c0a1'); commit;` |

Check: `select deleted_at from public.folders where id = '…c0f2';` gives null.

## 6. Purging the trash vs deleting a folder

`purge_trash` writes image rows before it deletes notes, so it takes the shared folders lock first.
It needs the owner: run `select set_config('request.jwt.claims', json_build_object('sub', (select id
from auth.users))::text, false);` in A before step 1.

| Step | A | B |
|---|---|---|
| 1 | `begin; select public.purge_trash();` | |
| 2 | | `begin; select public.delete_folder('…c0f1', 'trash');` (waits for A) |
| 3 | `rollback;` | (goes on) |
| 4 | | check below, then `rollback;` |

Check in B: `select trashed_at is not null from public.notes where id = '…c0e1';` gives `true`.
