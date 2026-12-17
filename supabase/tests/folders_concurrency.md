# Folders: two-session checks

`folders_dryrun.sql` runs in one session, so it cannot show the lock order of
`20261217100000_folders.sql`. These steps can. Run them on a **throwaway** database that has every
migration applied (a local `supabase start`, never the Cache server), in two `psql` sessions, A
and B, both as `postgres`. Each case starts from the setup below and ends with `rollback` in both
sessions.

Pass: every step finishes or waits as written, no `deadlock detected`, and the check at the end
holds.

## Setup (once, in A, committed)

```sql
insert into public.workspaces (id, name) values
  ('00000000-0000-0000-0000-00000000c0a1', 'Conc A'),
  ('00000000-0000-0000-0000-00000000c0a2', 'Conc B');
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

Clean up afterwards by deleting these rows, or throw the database away.

## 1. Hard delete of a note vs a workspace delete

| Step | A | B |
|---|---|---|
| 1 | `begin; delete from public.notes where id = '…c0e1';` | |
| 2 | | `begin; select public.delete_workspace('…c0a1', 'move');` (waits for A) |
| 3 | `commit;` | (goes on and finishes) |
| 4 | | `rollback;` |

Check: no deadlock. Before the fix, A held the note row and then needed the lock for the docs
update (`from_note_id` set to null), while B held that lock and waited for the note.

## 2. Moving a note between folders vs deleting its workspace

| Step | A | B |
|---|---|---|
| 1 | `begin; update public.notes set folder_id = '…c0f2' where id = '…c0e1';` | |
| 2 | | `begin; select public.delete_workspace('…c0a1', 'trash');` (waits for A) |
| 3 | `commit;` | (goes on: the note is trashed, still naming Q) |

Check in B: `select trashed_at is not null, folder_id from public.notes where id = '…c0e1';` gives
`true, …c0f2`.

## 3. Creating a subfolder vs deleting its parent

| Step | A | B |
|---|---|---|
| 1 | `begin; insert into public.folders (id, workspace_id, parent_id, name) values ('…c0f9', '…c0a1', '…c0f1', 'new');` | |
| 2 | | `begin; select public.delete_folder('…c0f1', 'trash');` (waits for A) |
| 3 | `commit;` | (goes on) |

Check in B: `select deleted_at is not null from public.folders where id = '…c0f9';` gives `true`.
Again with B first: A's insert waits, then lands at the top (`parent_id` null) and stays live.

## 4. Two moves that would make a cycle together

| Step | A | B |
|---|---|---|
| 1 | `begin; update public.folders set parent_id = '…c0f2' where id = '…c0f1';` | |
| 2 | | `begin; update public.folders set parent_id = '…c0f1' where id = '…c0f2';` (waits for A) |
| 3 | `commit;` | (fails: `a folder cannot go inside itself`, SQLSTATE 23514) |

## 5. Restoring a folder vs trashing its workspace

| Step | A | B |
|---|---|---|
| 0 | `select public.delete_folder('…c0f2', 'move');` (committed) | |
| 1 | `begin; select public.delete_workspace('…c0a1', 'trash');` | |
| 2 | | `begin; select public.restore_folder('…c0f2');` (waits for A) |
| 3 | `commit;` | (goes on: Q stays deleted, now with the workspace's deleted_at) |
| 4 | | `select public.restore_workspace('…c0a1'); commit;` |

Check: `select deleted_at from public.folders where id = '…c0f2';` gives null.
