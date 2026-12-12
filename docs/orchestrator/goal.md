# Goal

_Set 2026-11-19 · status: active_

**Goal.** Notes and docs live in workspaces on web and phone: I switch workspace where the filter
row was, create / rename / delete workspaces, move a note or doc between them, search, Ask, Find
and Research either this workspace or all of them, and Cache remembers where I was; everything
syncs and works offline as today.

**In scope.**
- W0 boards (desktop, narrow, phone; owner approves before code): switcher replacing the filter
  row (All / Lists / Docs / Links / This week dropped), new / rename, empty names stay empty, delete
  asks "move to Main" or delete the contents (Main renamable, never deletable), move a note or doc
  (⋯ and right-click), scope "this workspace / all" in search and in Ask / Find / Research, empty
  workspace, Archive and Trash across workspaces.
- W1 data: `workspaces` table + RLS, `workspace_id` on notes and docs, existing rows → Main, one
  undeletable Main per owner (enforced in the database), sync engine + web local copy + phone SQLite
  copy. Migration applied on the server only after the owner's go (dry-run first).
- W2 web: switcher, create / rename / delete, move, scopes, last workspace remembered, filters
  removed, capture and Keep import into the current workspace.
- W3 phone: the same, new APK on the owner's phone.

**Not in this goal.** Sharing, AI/MCP workspaces, phone Docs (M6, next: docs in the grid like the
web), vault / envs / chats in workspaces. Tags stay shared across workspaces.

## Done when

### Works
- [ ] Every workspace flow on web and phone, offline then back online; data survives reload /
  restart; scopes return only the chosen workspace's results · proof: tester runs + tests
- [x] Migration dry-run (owner and anon roles) then applied with the owner's go; existing notes
  and docs all in Main · proof: SQL output — 2026-12-12: migration + `supabase/tests/workspaces_dryrun.sql`
  (owner, non-owner, anon, privileges, Main guard, trash/move/restore, scoped search/ai_pieces)
  in one rolled-back transaction, exit 0, nothing left; applied with `-1`, exit 0; post-check
  exit 0; one Main, 0 of 20 notes and 0 of 16 docs without a workspace, newest updated_at unchanged
- [ ] typecheck, lint, test, build green; no console errors · proof: orchestrator runs

### Looks
- [ ] Matches the approved boards in both themes, narrow widths and the phone · proof: screenshots next to the boards

### Feels
- [ ] Keyboard paths for the switcher and dialogs, right-click / ⋯ move, focus returns · proof: tester run

### Holds up
- [x] RLS: no access to another owner's workspace, anon nothing; Main cannot be deleted even through
  the API; moving while offline / in conflict keeps the item · proof: SQL checks + tests + audit —
  dry-run (non-owner/anon/privileges/Main guard) passed on the live DB; workspacesSync*.test.ts
  (offline move, move in conflict, refused create rehomed, held behind unmade create); final audit
  verdict "met" (2026-12-12)
- [x] Final Opus audit: no blocker or major findings · proof: audit report — 2026-12-12 at d22a428:
  0 blocker, 0 major, 9 minor (#1 parked move behind a put-aside create, #2 move dropped after a
  refused create, #4 restore-undo label, #6 web keeps remembered scope after sign-out, #9 test file
  over cap → being fixed; #3 insert into a trash-deleted workspace is trashed by design, #5 stale
  empty count moves to Main, #7/#8 copy → owner)

### Shipped
- [ ] PRs merged on the owner's yes; web deployed; APK on the owner's phone; Brief 96284d55, TASKS,
  STATE updated; no TODO/stub in scope · proof: PR links, deploy id

## Owner decisions (2026-11-19)
- Workspaces replace the filters; notes and docs only; search scope this workspace or all, and Ask /
  Find / Research follow the scope; Main renamable, not deletable; deleting another workspace asks
  delete or move to Main; empty names stay empty; last workspace remembered; tags shared.
- Phone docs (M6) sit in the grid like the web; phone selection keeps Android's toolbar with Cache colours.

## Changes
- 2026-11-19: owner added "Ask / Find / Research follow the scope" before approval.
