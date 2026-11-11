# Cache — state and handoff

Read at the start of every session; update at the end of every unit and session. No personal
hosts, keys, IPs or paths here (those go in `CLAUDE.local.md`, which is gitignored).

_Last updated: 2026-11-11, after PR #2 (vault, envs, generator, link titles, doc tables) was
merged into `main` at 7266ddf._

## Current unit — next up

- Unit: offline-first and sync (`docs/TASKS.md` section 1, the three open sync items).
- Brief: e715a709 (offline-first local copy on every device, edits queue and sync, one quiet
  status dot), ec161f11 (sync conflict sheet: both versions as a line diff, keep this
  computer's / the other device's / both), 6ed50fae (live updates: other devices' changes show
  up quietly — open docs merge remote edits, devices list, lock/sign-out from another device,
  vault and env changes, tags; an open note edited elsewhere shows a small "updated on another
  device" hint; the web app notices a newer deployed version and offers a quiet refresh).
- Branch: start `feat/offline-sync` from an up-to-date `main`.
- CLAUDE.md rule: the server's Ollama builds embeddings once and they sync down; without a
  connection notes/docs/vault/envs work from the local copy, search falls back to on-device
  full-text, Ask/Research/Find say they need the server and keep the question. Never fake AI.
  (AI itself is a later unit: here only the offline storage, queue, status dot and offline
  full-text search.)
- Design: `design/desktop/index.html` board "conflict" (`.sheet.conflict`, "Edited in two
  places", "This computer and Phone both changed it while Phone was offline. Nothing is lost
  until you choose."), the status dot (find it in the boards/proto.css before building), and the
  notes/docs boards. Ask before inventing anything the boards don't draw (offline copy, queued
  states, the version-refresh prompt, the "updated on another device" hint wording).
- Settled already: secrets stay encrypted at rest; the local copy of vault/env rows is the
  ciphertext (never plaintext in IndexedDB); the web "nothing" policy key lives non-extractable in
  IndexedDB. Secret tables are not in the realtime publication today — adding them is part of
  6ed50fae and needs a migration (read, apply, verify; see `CLAUDE.local.md`).
- Suggested order: (1) map design + current realtime/saver code and list questions; (2) local
  store (IndexedDB) for notes/docs with a sync engine and edit queue; (3) status dot + offline
  behaviour + offline full-text search; (4) conflict sheet; (5) live updates for the rest
  (devices, lock/sign-out, vault/envs, tags, open-doc merge, new-version prompt).

## Built (web, live at the owner's web address)

- Checks: typecheck, lint, test (942 tests on 2026-11-11), build — all green.
- Auth and devices: derived sign-in secret (Argon2id), password only unwraps the vault data key,
  per-device policies, re-ask, remote sign-out enforced by the server, signed-out gate.
- Shell: dock, Ctrl K palette (notes/docs search rpc + Vault and Envs groups while secrets are
  open), overlay scroll, context menus with owners, toasts with actions, shortcuts, URL history.
- Notes: grid, capture, sheet, wikilinks/backlinks, Archive and Trash expanding below the grid,
  clickable web links, the link row with server-fetched titles (`link-title` edge function),
  untitled notes (a body starting with a blank line).
- Docs: live markdown, outline, code blocks, tables (grid edited in place; `| a | b |` + Enter,
  `/table`, spreadsheet paste; Backspace selects/deletes a table).
- Secrets: gate that unwraps the key (first setup from the board), corner countdown, spinner while
  checking, copy-and-clear clipboard (30 s, drained toast), locking across tabs.
- Vault: list/detail, edit in place, generator (EFF words), password history table, one-time
  codes (ring, Alt T), reuse/weak line, trash in Trash, Bitwarden/Chrome/Firefox/KeePass import
  with a preview sheet (Settings → Data → Import).
- Envs: projects/files/keys, inline editing, masking by key name, paste/drop merge with Undo
  (never blanks stored values), Copy file, Save to disk, diff vs `.env` and `.env.example`
  check, `.env` import from Settings.
- Server: migrations applied through `link_titles`; client roles have no TRUNCATE/TRIGGER/
  REFERENCES; `link-title` function owner-only, refuses private/metadata addresses, 7-day retry
  for failed titles.

## Decisions (made by the owner — do not re-ask)

- All recorded in memory: security decisions, UX decisions of 2026-11-10/11, vault/envs
  decisions. Read memory first.
- Undesigned copy that is kept: "Could not reach the server", "Couldn't save. Copy your text.",
  "Too many tries. Wait a minute.", "Nothing here.", "Couldn't read this file.", "Moved back to
  vault", "Added <file>", "Imported 12 logins · 3 already here", "This login was moved to trash",
  "Not a valid key", "This password is weak.".

## Open questions (ask the owner, a/b/c/d)

- A real slash-command menu for docs (today `/table` is a typed command only) — needs a board.
- Stored link titles outlive deleted notes (no pruning yet) — prune on purge?
- Settings rows for "Secrets stay open for" / "Clear copied secrets after" (constants today).

## Known risks

- `link-title`: DNS rebinding between the address check and the fetch can't be pinned in the
  edge runtime; mitigated by a re-check after fetching. Recommend restricting the edge
  container's egress (documented in `docs/self-hosting.md`).
- Not verified in a real browser: the corner countdown (needs a timed secrets policy), Windows
  Hello, Firefox's masked password field, Ctrl+click on a link in a note's title line,
  clipboard-dependent toasts (the test browser blocks the clipboard).
- `apps/web/src/lib/mdTable.ts` has an unused `pipeRanges` helper — remove it.

## Project gotchas

- Vite on Windows serves half-written files: touch + curl every written file.
- Check chains must stop on a failed `npm test` (grep alone hides failures): check the exit code.
- Tests that wait for async crypto must wait for the result (`vi.waitFor`), not one macrotask.
- Haiku testers: tool steps are slow — toasts (3–8 s) expire before a click; poll for
  `.toast.show` and click its button in the same javascript call. Ref clicks can land off-screen;
  prefer javascript `.click()`.
- The test browser blocks clipboard writes and downloads; don't count those as app bugs.
- Plain-http title fetches: the edge runtime ignores a custom `Host` header.
- Policies use `public.cache_is_owner()` for RLS; new tables inherit no TRUNCATE etc.

## Test data rules

- Create only notes/docs/vault items/env projects named "QA …" / "qa-…" with obviously fake
  values (`fake-…`, `example.test`, RFC TOTP key `JBSWY3DPEHPK3PXP`). Never type a real
  password. Delete QA data permanently when done (check titles before deleting).
- The owner's real notes and docs live in the same instance: testers never touch anything they
  didn't create.

## Reminders for the owner

- Set the browser pane's "Showing passwords and envs" back to "Password" when QA is done.
- Settings → Devices has four stale "Chrome on Windows" rows from dev origins: sign them out
  (agreed; do it at the end of the next QA).
- Mark the GitGuardian incidents on PR #2 (fake test passwords such as `hunter2`, `fake-one`)
  as test credentials.

## Remaining work after this unit

1. Remaining Settings rows (idle auto-lock, secrets open time, clear copied secrets, password
   change, QR). Need devices columns and a migration; ask the owner.
2. AI (Ollama): confirm the setup with the owner first.
3. Hybrid search vector part.
4. Self-hosting release.
5. Desktop (Electron, the primary app), mobile, browser extension.
6. Pasted images and videos (storage bucket), agent access (needs boards), CLI.
