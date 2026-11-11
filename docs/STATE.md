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
- DONE 2026-11-11: PR #4 (`feat/offline-sync` → `main`) open for the owner to merge; web deployed
  from the branch (version.json 20261111190210); Brief e715a709/ec161f11/6ed50fae done; TASKS
  ticked. Vault offline read verified in the browser (list + detail from the encrypted copy).
- NEXT unit: Brief 9de2c177 — login edit form: "Setup key" label + placeholder "Key or link from
  the site" in edit mode, paste/drop a QR screenshot to read the key locally (owner decided).
  Then the remaining Settings rows (idle lock, secrets open time, clear copied secrets, offline
  limit with password to change, password change, QR) — ask the owner and draw first.
- Status (2026-11-11 evening): ALL BUILT on `feat/offline-sync`. Migration `sync` applied.
  - Core engine `packages/core/src/sync/` (IndexedDB v2: snapshot + queue + conflicts + encrypted
    secret rows + wrapped key; conditional push on the editor's base; base-aware 3-way merge;
    tombstones; per-tab origin; atomic queue steps).
  - Web: `apps/web/src/features/sync/` (local copy, status dot, refused edits, live updates,
    offline open), `features/conflict/` (inline split view with per-change picks), Settings →
    Connection synced time + Disconnect confirm, offline Ctrl K search, new-version prompt
    (`version.json` from the build), offline password check with escalating backoff, 7-day
    offline limit for secrets, app icon (`design/icon/`, `scripts/build-icons.mjs`).
  - Every piece had Haiku QA + one or more Opus audits; all findings fixed. Verified in the
    browser by the orchestrator: offline capture/reconnect, merges, conflicts (split, picks, Undo,
    sides), swaps after remote edits, tags/devices live, dot, Connection, offline search, icon.
  - Not verified live: offline reload with the Password policy, remote sign-out of a second
    device, env offline read (no env projects exist yet), the new-version prompt (shows on the
    next deploy).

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

### Offline and sync (owner, 2026-11-11)

- Status dot: at the dock pill's right end, hidden when everything is synced; faint grey when
  offline; muted warn tint when edits are waiting and keep failing (or a conflict is pending).
  Tooltip "Offline · 3 edits waiting" / "Couldn't sync · retrying"; click opens Settings →
  Connection.
- Settings → Connection: build "synced just now / 5 min ago"; offline shows a faint "Offline"
  status and "Last synced 5 min ago".
- Offline Ctrl K searches the local copy and shows one faint foot line "Offline · exact words".
- Local copy (IndexedDB): notes, docs, tags, vault/env rows as ciphertext and the wrapped key, so
  secrets open offline under this device's policy (password checked by unwrapping locally).
  Never plaintext secrets in IndexedDB.
- Drafts: keep the localStorage note/doc drafts as a second safety net next to IndexedDB.
- Disconnect with unsynced edits: subtitle "3 edits waiting to sync", button off until synced.
  A remote sign-out wipes the local copy at once regardless.
- Remote lock: no new Lock action; remote sign-out becomes instant via realtime on `devices`.
- Conflicts: notes and docs get the sheet ("<Doc> was edited in two places"). Vault/envs merge
  per field (last write wins per field). Pin/tint/archive: last write wins, silently.
- Conflict view REDRAWN inline (owner, 2026-11-11, replaces the overlay sheet board): the open
  note sheet widens (~920 px) into two full columns "This computer" | "<Other>", unchanged lines
  aligned across, changed lines tinted (warn left, good right); "Keep this computer's" under the
  left column, "Keep <Other>'s" under the right, primary "Keep both changes" centred below; title
  "Edited in two places" + the board's sentence as one faint line above. No popup: if the item
  isn't open, its card shows a small warn mark and "Edited in two places", and opening it shows
  the split. Docs split the page the same way (outline hidden while split).
  Refined: no outer frame, only the vertical line between the columns; no row lines; tight
  rows; tinted bands with a small gap and radius (not table-like). Per-change picking: each side
  of each differing block toggles in/out of the result (default both in); the side buttons stay
  as shortcuts; the primary reads "Keep both changes" until picks differ. Defaults taken: a doc
  split shows the whole doc scrolled to the first change; a conflicted card's line replaces its
  reminder until resolved; after a choice the doc/note stays open with the result. Approved for
  build (2026-11-11): "Keep selected" toasts "Kept your picks" with Undo (same window as "Merged
  both"); the two side buttons resolve in one click. Later (owner): the split is base-aware — a
  change only one side made starts with just the changed side ticked (old line unticked, still
  clickable); clashes start with both ticked; "Keep both changes" = those defaults, any other
  pick → "Keep selected". The warn dot for a conflict opens the first conflicted item.
  Conflict sentence: "…while this computer was offline." only when this computer's edit was made
  offline; otherwise the clause is dropped: "This computer and Phone both changed it. Nothing is
  lost until you choose."
  Checklist boxes on a conflicted card stay clickable (a toggle is another queued edit). If the
  local copy exists but can't be read, clicking Disconnect shows "Couldn't save. Copy your
  text." and retries the read. The dot's click target stays clear of the back arrow (~21 px).
- "Keep both changes": line merge (unchanged once; one-side change takes that side; both-side
  change keeps both, this computer's first); toast "Merged both" with Undo.
- Device name: a migration records the last editing device on notes/docs; the sheet uses its
  name ("Keep Phone's"), fallback "the other device".
- Dismissing the sheet (Escape/scrim): conflict stays pending, nothing overwritten, dot shows
  warn, reopening the item brings the sheet back; several conflicts queue one after another.
- Open note edited elsewhere: nothing unsaved here → new text swaps in quietly; typing in
  progress → sheet foot shows "Updated on another device" in place of "Edited …"; on save
  non-overlapping changes merge, overlapping ones open the conflict sheet.
- Open doc: same as notes (apply in place keeping the caret, merge, sheet on overlap; hint near
  "edited just now").
- New deployed version: toast "A new version of Cache is ready" + "Refresh", only when no
  note/doc is open and nothing is waiting to sync. Each deploy writes a version file; checked on
  focus and hourly.
- Link-title pruning: later, its own unit.
- Offline open (owner, 2026-11-11): a stored session with the server unreachable opens Cache from
  the local copy. Nothing/biometric open as usual; "Password" is checked on the device by
  unwrapping the locally kept wrapped vault key. Syncs when the server is back.
- Vault/envs offline, this unit: the encrypted copy is kept on the device so logins and env
  values can be viewed and copied offline under the device's policy. Editing secrets offline
  shows "Could not reach the server"; an offline queue for secret edits is a later unit.
- Swap guard: any pressed pointer on the page pauses incoming swaps until it's released.
- Offline limit (owner, 2026-11-11): if this device hasn't reached the server for 7 days, opening
  secrets asks for the password (checked on the device), even on Nothing/biometric devices;
  server contact resets it. Later a per-device Settings row sets it (e.g. 3 days / 7 days /
  2 weeks / never) and changing it asks for the password — built with the other Settings rows.
- Offline password check backoff: waits of 1, 5, 15, 60 min after each 5 misses ("Too many
  tries. Wait a minute."); a correct password resets.
- Disconnect with edits that would be lost (refused, conflicted or waiting): stays usable behind a
  confirm sheet styled like the conflict sheet: title "2 edits haven't synced", line
  "Disconnecting removes them from this computer.", the notes/docs listed by title, buttons
  ghost "Copy text", spacer, ghost "Cancel", warn pill "Disconnect".
- Refused edit (server says no for good): the toast "Couldn't save. Copy your text." gets Copy; the
  warn dot's click opens that note/doc, whose foot reads "Couldn't save" with Try again / Discard
  in its ⋯ menu.
- The status dot overlays the pill's right padding (pill keeps its width; nothing moves).
- Dot tooltips: conflict "Edited in two places", refused "Couldn't save. Copy your text.".
- Technical defaults (orchestrator): conflicts detected against the server `updated_at` the
  device last saw (conditional update, server clock); offline creates use client UUIDs; one
  migration adds `tags`, vault and env tables to the realtime publication plus the last-device
  column.

### App icon (owner, 2026-11-11)

- Source of truth: `design/icon/icon.svg` (full tile, Matro/Mnemo family, glyph box 96 px at
  x 16 / y 18 on purpose — don't normalise to 84) and `design/icon/logo.svg` (glyph only; the
  gaps and the keyhole are real mask holes, so the surface shows through; the glyph is #F3F1EC,
  so ask before using it on a light surface).
- Web icons come from `scripts/build-icons.mjs` (local render, no network).
- Desktop (Electron .ico/.png via the same script) and mobile (Expo icon + adaptive-icon +
  monochrome) take their icons from `design/icon/icon.svg` when those apps exist.
- The logo goes nowhere in the UI the prototype doesn't already show.

## Open questions (ask the owner, a/b/c/d)

- None open. Answered 2026-11-11: a device revoked while closed wipes its copy and queue as soon
  as the server refuses it (offline expiry keeps the copy until then); old QA data deleted (15
  docs, 29 notes); docs slash-command menu gets a board later as its own unit; "Secrets stay
  open for" / "Clear copied secrets after" become per-device rows in the Settings unit.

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
