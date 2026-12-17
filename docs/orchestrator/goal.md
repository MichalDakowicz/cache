# Goal

_Set 2026-12-17 · status: active (owner approved 2026-12-17)_

**Goal.** Folders inside workspaces on web and phone (Brief b5773ee5): in a School workspace I keep
general notes at the top and one folder per subject, folders can hold folders; I open a folder from
the row of folder pills, go back up, create / rename / delete folders, move notes and docs in and out
(⋯ "Move to…" and drag on the web), search, Ask, Find and Research this folder, this workspace or
all; Archive and Trash show where an item lived and Restore puts it back; everything syncs and
works offline as today.

**In scope.**
- F0 boards (desktop, narrow, phone; owner approves before code): folder pill row under the
  switcher (name + count) with "new folder"; inside a folder the switcher reads "School › Maths"
  with a back step and the row shows its subfolders; empty folder; new / rename folder; delete
  dialog (move contents up a level, or delete them to Trash) and empty-folder delete with toast +
  Undo; "Move to…" picker with workspaces and their folder tree; drag a card onto a pill or the
  workspace name; scope seg This folder / This workspace / All; folder name faint on search
  results, Archive and Trash ("School › Maths"); phone chip row, folder pill with back arrow, move
  tree sheet.
- F1 data: `folders` table + RLS (owner, workspace, parent, name, soft delete), `folder_id` on
  notes and docs; a folder's parent sits in the same workspace and never forms a cycle; moving an
  item to another workspace leaves its folder; deleting a folder moves its contents up or trashes
  them, subfolders included; Restore falls back to the nearest surviving parent, then the
  workspace top, then Main; `search_all` / `ai_pieces` / `ai_index_total` and the `ai` function
  take a folder scope (subfolders included); sync engine, IndexedDB and SQLite copies. Migration
  applied only on the owner's go, dry-run first, cache DB only.
- F2 web: pill row, open / back, new / rename / delete, "Move to…" picker, drag, capture and
  Keep import into the open folder, scopes, last place remembered.
- F3 phone: the same with chips, back arrow and Android Back, move tree sheet; new APK.

**Not in this goal.** Folder colours or icons, manual folder ordering (folders sort by name),
sharing, vault / envs / chats in folders, drag on the phone.

## Done when

### Works
- [ ] Every folder flow on web and phone, offline then back online; data survives reload / restart;
  each scope returns only its results · proof: tester runs + tests
- [ ] Migration dry-run (owner, other owner, anon) then applied with the owner's go; existing notes
  and docs untouched (no folder) · proof: SQL output
- [ ] typecheck, lint, test, build green; no console errors · proof: orchestrator run

### Looks
- [ ] Matches the approved boards in both themes, narrow widths and the phone · proof: screenshots
  next to the boards

### Feels
- [ ] Keyboard paths for the pill row, picker and dialogs; focus returns; drag shows where it lands;
  Back goes up one level on the phone · proof: tester run

### Holds up
- [ ] RLS: no access to another owner's folders, anon nothing; no cycles or cross-workspace parents
  even through the API; moving or deleting while offline or in conflict keeps every item · proof:
  SQL checks + tests
- [ ] Final Opus audit: no blocker or major · proof: audit report

### Shipped
- [ ] PR open (owner merges); web deploy and APK on the owner's yes; Brief b5773ee5, TASKS, STATE
  updated · proof: PR link

## Owner decisions (2026-12-17)
- Folders in folders (any depth); folders hold notes and docs; folder pill row above the grid, grid
  shows the loose items of the current level; "Move to…" + drag on desktop/web; delete asks each
  time (move up / delete), empty deletes with Undo, no colour or icon; scope adds "This folder"
  inside a folder; Archive/Trash show "Workspace › folder", Restore falls back up the tree; phone
  chip row + back arrow + Android Back.

## Orchestrator defaults (reversible, told to the owner)
- Folders sort by name; capture and Keep import land in the open folder; the last place (workspace
  and folder) is remembered; a search result from another folder opens without navigating.
- Coordination: `feat/note-images` touches the note/doc models too; its migration is already on the
  server. The folders migration gets a later timestamp; whichever branch merges second rebases.
