# Cache — state and handoff

Read at the start of every session; update at the end of every unit and session. No personal
hosts, keys, IPs or paths here (those go in `CLAUDE.local.md`, which is gitignored).

_Last updated: 2026-12-22, M5, the phone share sheet, is merged. M7, Vault and Envs on the phone, is next. Videos are parked._

## Current unit — next up

- NOW: M7, Vault and Envs on the phone, viewing and editing (goal in `docs/orchestrator/goal.md`).
  - Boards 58–79 APPROVED (owner, 2026-12-22) with every "Proposal:" in them. The dock is icons only,
    44 px each, no gaps, and loses its status dot: a card says "Couldn't save. Copy your text." the
    way it says "Edited in two places" (board 17), the rest is in Settings → Connection. Phone only;
    the web keeps its dot. Generator, password history, scanning a one-time key and "Paste .env" are
    in; comparing env files, the `.env.example` check and saving to disk stay off the phone.
  - QA uses a throwaway local server with made-up logins and its own emulator, never the owner's
    vault (details in `CLAUDE.local.md`). The release app signs in to it unchanged.
  - Trash lists deleted env files and projects too, on the web and the phone (owner, board 65). Until
    it is built, only the Undo toast brings one back.
  - Risk, low: on the test server an anonymous realtime subscriber learns that a vault row changed
    (an event with no data). Not checked on the real server.
- DONE 2026-12-22 (merged, PR #46): M5, the phone share sheet (Brief 2e837412). Goal archived in
  `docs/orchestrator/goals/2026-12-22-images-in-docs-share-sheet.md`.
  - Text, links and pictures shared from another app open a card over it (boards 19, 20, 57); Save
    makes a note in Main, top level, and leaves a "Note saved" toast. Works offline.
  - How: `modules/share-in` has its own window (`ShareActivity`, own task) that runs a second React
    root, `share`, on the app's one React host, so there is one local copy and one edit queue. The
    controller (`features/share/shareController.ts`) is one per app run and shared by all windows.
  - The waiting card is kept in the encrypted draft store and comes back after Android kills Cache.
    Nothing is written while Cache is locked. Locked: Cache's own lock first, then the card. Signed
    out: Cache opens on Connect and the share is dropped.
  - A share that comes while a card waits replaces it, or is added below when you typed on it.
  - The `expo` patch also covers two windows on one React host: Recents resumes one before it pauses
    the other, and React Native asserts on that.
  - Also fixed: a picture for a doc goes to the empty row that has the caret.
  - Known limits: some apps (Android Settings) hide the toast; a link shows its host, not its title;
    one picture may take 60 s to load, then it is refused; pictures still being copied when Cache is
    killed are lost if the card was typed on; a card back after a kill needs a tap for the keyboard.
  - Not verified: sign-out with a card waiting (tests only); a message after unlocking about a
    picture that failed behind the lock (tests only).
- DONE 2026-12-21 (merged, PR #45): images in phone docs.
  "Add image" is the first row of the open doc's ⋯ sheet (Gallery / Camera), and a keyboard image
  paste works on a doc line. The picture goes under the caret line, after a whole table or closed
  code block, above an unclosed one, or at the end when no line is being edited.
  - Also fixed for notes and the capture bar: a camera photo was lost when Android killed the app
    behind the camera, or rebuilt its screen (font size, language) while the camera was open.
  - Needs two `patch-package` patches in `apps/mobile/patches/` (`expo`, `expo-modules-core`),
    applied by `postinstall`; the install fails when one no longer applies. Redo them on every Expo
    upgrade: patch-package cannot generate them inside this workspace, so diff against the
    published package. The picker keys assume one registration per contract class.
  - Known limits: a photo accepted more than 5 minutes after opening the camera is lost if the app
    was killed meanwhile; one recovered while Cache is locked is lost if the app is killed again
    before the unlock; a picture for a doc deleted meanwhile vanishes without a message; a keyboard
    paste into a new, still empty doc is dropped, and one can vanish if the caret leaves the line
    before the copy finishes.
  - Open, rare, after a kill or rebuilt screen only: a caret on a blank row above a checklist splits
    the first item (a stray empty item, the tick moves to it); fix in `insertImageRows`, which the
    web shares. A title that reopens as a list item or code puts the picture one row too high.
  - Not verified: a real phone; a keyboard image paste into a doc on a device; sign-out with the
    camera open (tests only).
- DONE 2026-12-17: folders inside workspaces (Brief b5773ee5, PR #43, goal archived in
  `docs/orchestrator/goals/2026-12-17-folders.md`). Owner decisions: folders nest any depth, hold notes
  and docs; a pill row (chips on the phone) under the switcher shows the current level's subfolders
  with whole-subtree counts; inside a folder the switcher reads "‹ School › Maths" (phone "‹ Maths",
  tap or Android Back goes up); "New folder…" under "New workspace…" and in Move to…, and (web, 2026-12-21)
  in the page right-click menu, made in the open workspace or folder; Move to… is a
  workspace/folder tree, plus drag onto pills/crumbs on the web; delete asks move up / delete
  (empty folder deletes with Undo); scope This folder / This workspace / All; Archive/Trash and
  search show "School › Maths"; restore goes to the nearest live folder. Boards approved (8c59d1f).
  - Built: migration `20261217120000_folders.sql` + `supabase/tests/folders_dryrun.sql` +
    `supabase/tests/folders_concurrency.md` (two-session runbook, scratch DB only); `ai` folder
    scope; core `packages/core/src/folders/*`, sync (folders table, IndexedDB v6, push order,
    cascades mirrored in the local view); web and phone UI. Several review rounds on each layer.
  - Merged with images (head 8abc652): the folders migration has a later stamp than the images ones
    and rebuilds `search_all` (captions stay in snippets) and `purge_trash` (takes the folders lock
    before it touches image rows) from their images versions; `images_stamp` and
    `images_follow_body` stay as they are, since a folder move, delete or restore never writes a
    body. IndexedDB is version 6: both branches had their own version 5, so the step adds whichever
    stores are missing. The phone's SQLite copy needs no change (one `rows` table for every kind).
    Phone folder boards are 47–56 now; the images boards keep 40–46.
  - Checked on a local scratch Postgres with every migration in order: the folders, workspaces and
    images dry runs.
  - Checked 2026-12-17 on the cache DB: migration + `folders_dryrun.sql` in one transaction, rolled
    back, every check passed, notes and docs identical before and after. Every case in
    `folders_concurrency.md` passed with two sessions in a scratch database made from the live
    schema (no data; dropped afterwards): the second session waited on the lock, no deadlock.
  - Migration applied on the owner's go (2026-12-17, backup first, notes and docs unchanged). `ai`
    deployed from the branch the same day: an older `ai` ignores the folder and searches the whole
    workspace, so it always goes out before the web.
  - Checked in a browser against the real server: create, nest, rename, open by mouse and keyboard,
    capture into a folder, Make it a doc, Move to…, drag onto a pill and a crumb, delete with
    contents and empty with Undo, Trash place and Restore, search and Ask in a folder, offline
    create and move then sync, reload, narrow and light.
  - Checked on the emulator: chips, Android Back up the levels and out, Move to… with Undo, rename,
    delete moving contents up, search scopes, offline move and delete through an app kill, live sync
    with the web.
  - Found and fixed on the way: notes and docs dropped `folder_id` when read, so the grid showed
    them at the workspace top; opening a folder from the keyboard lost focus; a release APK kept
    the old JS bundle when only `packages/*` had changed (APKs built before 2026-12-17 may carry it).
  - Not verified: Find and Research in a folder, a screen reader, screenshots next to every board.
- DONE 2026-12-17 (merged, PR #42; web deployed): pictures in notes and docs, web + phone
  notes. Shipped: paste / drop / pick (web), gallery / camera / keyboard paste (phone); header,
  in-text or attachment placement (several allowed); image viewer with ⋯ (move, caption, Save
  original, remove + Undo); "Waiting for connection" and failed-save toasts; Keep import brings
  its pictures in as header images. Storage: compressed display copy (WebP, long edge 2560 px,
  EXIF stripped, GIF / animated WebP kept, ≤ 25 MB input) plus the untouched original.
- Owner decisions: stored as-is in a private, owner-only bucket (no extra encryption on the
  device); header / in-text / attachment in notes and docs; all display copies kept offline and
  fetched in the background, originals only on "Save original"; images follow their note/doc to
  trash; an image removed from text, or a purged note/doc, goes after 7 days (Undo in the
  meantime); AI ignores pixels, typed captions are indexed; phone share sheet comes with M5.
- Migrations (applied on the owner's go, dry-run first): `20261216100000_images` (bucket,
  `images` metadata table, RLS, storage policies) and `20261217100000_images_line_match` (server
  line matching fix). Applying storage policies needs the role grant in `docs/self-hosting.md`.
- Open, not verified: an image on a second device; a real Google Keep Takeout with pictures;
  screenshots against the approved boards; a browser re-check of Shift+F10 and Esc in the web
  image menu; "Save original" writes to DCIM while its
  toast says "Saved to Pictures" (wording or folder to settle).
- Merged with main's M6: phone doc cards show pictures and "N attachments" like the web's; "Start a
  doc" in the capture bar takes its pictures along (handed over once the doc is stored). An open
  doc on the phone shows its pictures in place and keeps image lines out of the text editor (image
  ⋯ works as on notes); adding an image to a phone doc (doc ⋯ "Add image", board 46) is the
  follow-up PR.
- NOW (2026-12-17): M6 · Docs on the phone (Brief 431c0a03, goal in `docs/orchestrator/goal.md`),
  built on `feat/mobile-docs`, merged (PR #41). Docs sit in the phone grid with notes (doc badge), start
  from "Start a doc" in the capture bar (typed text becomes the title), show in search under the
  workspace scope and in Trash, and open in the doc screen: live markdown on the caret line only,
  outline sheet, ⋯ sheet matching the web doc menu (no pin, tint, archive or add tag), working
  tables (desktop parity, no new menus), wiki links, the conflict view, and a 300 ms save with drafts.
  Phone QA runs on the emulator (AVD `cache-qa`), not the owner's phone. The APK for the owner's
  phone waits for the merge.
- Also fixed in the note editor along the way: own-save echoes no longer show "Updated on another
  device" or revert text; a hardware Enter splits once; fast or pasted markers no longer double;
  screens under an open note or doc are hidden; the privacy cover clears after Back and relaunch.
- Known limits (M6), kept as they are:
  - Two quick on-screen Enters (under ~0.4 s) can give one new line; the keyboard connection
    restarts when focus moves between lines. Notes on main behave the same; fixing it needs an
    editor redesign.
  - Hardware Backspace on an empty line does nothing (Android doesn't send it to JS).
  - After a hardware Enter mid-line, the caret can land at the end of the new line.
  - Within 1 s of a marker being taken, a pasted literal marker is read as typing.
  - A table cell holding a typed backslash before a pipe shows as a plain pipe.
  - Draft recovery edge cases need the memory store fallback (SQLite failing to open) or a kill
    inside a multi-step window.
  - A text-only doc made of a lone `#` counts as blank.
- Follow-ups:
  - The lock check on return after Back + relaunch may be skipped (same dropped AppState event);
    this predates M6.
  - Should `[[wiki]]` links prefer the current workspace? Owner undecided; the rule lives in core
    `wikiTarget`.
  - Folders inside workspaces are next (owner's school example: a School workspace with general
    notes plus one folder per subject).
  - Images are in progress on `feat/note-images`.
- DONE (owner, Brief 96284d55, 2026-12-12): note workspaces, PR #38 merged (be69cda), web deployed
  20261212144252, APK from bf1a78b on the owner's phone.
  Built: W1 data (`workspaces` table, one undeletable Main, `workspace_id` on notes/docs, delete =
  soft delete that moves contents to Main or trashes them, server-stamped `deleted_at`, scoped
  `search_all` / `ai_pieces` / `ai_index_total`, `ai` function scope + resume/approval checks; sync
  engine, IndexedDB and SQLite copies, delete keeps its queue place, refused workspace ops dropped and
  their queued notes rehomed to Main, 40P01/40001 retried); shared logic in
  `packages/core/src/workspaces/*` (view, delete, scope, menu, memory, actions); W2 web (switcher
  replaces the filter row, new/rename/delete sheets, move from ⋯ and right-click, Archive/Trash
  name the workspace, scope seg in Ctrl K and the Ask popover, scope captured per question, palette
  Shift+Tab reaches the seg); W3 phone (pill, switcher sheet, name/delete cards, move with Undo,
  scope seg in search, settled rows). Two review rounds on the data layer, one each on web and phone.
- Migration applied on the owner's go (2026-12-12, dry-run rolled back first; all notes and docs in
  Main, edit times untouched). `ai` deployed from the branch the same day.
- Owner, 2026-12-12: the delete sheet uses the singular for one item ("1 note or doc is in it.").
- Orchestrator defaults (told to the owner): long names ellipsize at 192 px on the web switcher;
  Archive/Trash links stay visible on an empty workspace when either holds something; kept questions
  keep the scope they were asked in (web-side store `cache-ai-kept-scope`); phone docs in search wait
  for M6; a result from another workspace opens without switching.
- Verified 2026-12-12: web run in the owner's tab and phone runs on the owner's phone (every flow,
  offline create then sync on the web); fixed from them: the Ctrl K scope seg had no styles, the
  phone scope pill went square after a switch (inner view flattened by Fabric; `collapsable={false}`).
- Owner checked 2026-12-12: a cold restart on the phone keeps the workspace; Ctrl K Tab still opens
  Ask (signed in on 5200).
- Not verified: a signed-in check on the live site, the deadlock retry (needs two sessions).
- Noticed, outside this unit (owner's call): web move toast has no Undo while the phone's has (the
  desktop board has none); the remembered `cache-workspace` keeps a deleted id until the next pick
  (the view falls back to Main); phone Trash "Delete forever" acts at once with no confirm;
  the phone tester saw taps on a scrolled Trash list open a different note once or twice (not
  reproduced); a note card preview shows whatever the note holds, credentials included.
- Phone QA note: another session may be driving the same phone over adb (it launched the Matro
  receiver every ~10 s on 2026-12-12); check `logcat` for `from uid 2000` starts before a run.

- NOW (owner, 2026-12-09): `fix/editor-select-copy-enter`. (a) Enter in the doc editor adds one line (no blank paragraph line); notes were already one row. (b) Copy icon ('Copy text') next to ⋯ in the note sheet foot and next to "Ask about this" in the open doc, copying the live text. (c) Drag-select across lines starting mid-line in docs and notes: a cross-line selection is replaced by typing/Enter/Delete/Backspace/paste/cut, copies as markdown, one undo step in docs (notes have no undo); format keys and Tab are no-ops on it; token delimiters are kept only when a token is selected whole; jsdom added as a web devDependency for DOM tests. Not verified: signed-in app, real AltGr/IME over a selection; a doc selection from a list/heading line start begins after the marker.
- NOW (owner, 2026-11-19, Brief 301383c1, 12868a33, 4eb94ba9, 431c0a03, 96284d55 sent together):
  goal archived in `docs/orchestrator/goals/2026-11-19-doc-editing-keys.md`. Unit 1 merged (PR #33,
  2026-11-19; web deployed 20261119185510, live bundle checked for the new selection rule and menu code, no signed-in check on the live site):
  Ctrl/⌘ B `**`, I `*`, E `` ` ``, Shift X `~~` in the doc editor (wrap; unwrap; a selection
  holding marks merges into one; a selection inside a mark splits it; empty pair at the caret;
  refused in code, inside inline code and when the line's block kind would change; inside the
  cell on table rows; a Mac takes ⌘ only); inline marks nest when rendered (`***x***`,
  `~~**x**~~`, `*a **b** c*`); Tab inserts a tab on plain doc lines and note rows (after a block
  marker; with a selection it indents the line), Shift Tab removes one, lists/tables/code keep
  theirs; Escape leaves the doc editor (in focus mode it leaves focus mode first; the shell no
  longer emits Escape for keys a screen already handled); the `---` rule sits centred
  (35/35 px); selection uses `lineHi` on web (`::selection`) and phone (highlight, caret,
  handles via `caretProps`); TSV paste needs a real grid (tab-indented prose stays text).
  Owner defaults: Tab with a selection indents the line instead of replacing the text; cards keep
  `pre-line` (a tab shows as one space on a card).
- Owner, same evening: right-click on selected text must keep it. Built on the same branch: mouse
  right-click inside a selection doesn't move the caret / activate a line / clear a table pick
  (no selection: caret placed as before); the mouse-opened text menu keeps focus in the text and
  drives arrows/Enter/Escape from a capture listener (keyboard openers still focus the menu); the
  text menu opens only for a field or a click on the selection; capture, vault popovers and the QR
  popover treat the menu as inside; the menu closes on lock. Two Opus audits, browser-checked.
- Unit 2 boards merged as proposals (PR #32, 2026-11-19; phone boards 25–37 stay "proposed"): format bar on a doc selection, Cache's
  own phone selection menu (needs native ActionMode code, feasibility first), phone Docs (M6,
  boards 27–32), note workspaces (desktop + phone 33–37). Open questions for the owner are in the
  PR: Docs dock item vs chip; what belongs to a workspace; search/Ask/tags across workspaces;
  Main rename/delete; empty names; last workspace per device; format bar on touch browsers.
  Nothing of these is built until the owner answers these and approves the boards.
- Then: M5 share sheet (TASKS order) unless the owner picks phone Docs or workspaces first.
- QA data "QA hr", "QA tab", "QA cap" moved to the trash after the merge (2026-11-19); the owner
  removed them 2026-12-12.
- Earlier: M5 share sheet was next after M4. M4 "Google Keep Takeout
  import on the web" merged (PR #30, 2026-11-19) and the web deployed (20261119164621; live
  bundle checked for the Keep worker and Import hint, no signed-in check on the live site). Goal
  and evidence archived in `docs/orchestrator/goals/2026-11-19-m4-keep-import.md`. Brief 9e343a05
  stays open for its nightly encrypted export half.
- M4 as built (2026-11-18/19): importer in `packages/core/src/keep/*` reads the zip by random
  access (central directory, ZIP64, local-name check, fflate inflate counted as it comes out;
  1 MB per note, 50 MB incl. compressed bytes, 20,000 notes; shared offsets and local extras
  over 4 KB refused) in a web worker; creates go through the engine in batches of 100 keeping
  Keep's created/edited dates; a realtime flush over 50 changes becomes one debounced pull
  (capped at 10 s) on web and phone. Owner, 2026-11-19: "already here" is a loose match (title
  and text with spacing and blank lines trimmed, a trailing tag-only line ignored; a loose
  duplicate's labels are not merged), the toast "Couldn't import these notes." is approved. The
  owner's real export (3 notes) is imported and kept; QA notes were deleted from the server.
- Not verified (M4): a 20,000-row preview sheet's scrolling, Takeout exports in other languages
  (the reader expects a `Keep/` folder), the phone with the new batcher (the phone check used the
  Nov 18 APK; the batcher reaches the phone with its next build). M3 merged (PR #29, 2026-11-18) and the web
  deployed (20261118205801). M0 boards (PR #23), M1 (PR #27) and M2 (PR #28) merged 2026-11-17.
- Owner, 2026-11-18 (M4): "already here" = same title and body (trimmed) against all notes incl.
  archived and trashed; Keep's trashed notes left out and counted ("N were in Keep's trash, not
  imported"); created and edited dates kept without a migration (push keeps `updated_at` on
  creates); toast "Imported 212 notes · 3 already here"; fflate (MIT), streamed, only Keep JSON
  inflated; each note JSON ≤ 1 MB, import ≤ 50 MB / 20,000 notes, else "Couldn't read this
  file." (also for a zip without Keep notes); offline import allowed through the local copy.
- NEXT: M5 share sheet; the phone's next APK carries M4's realtime batching (build and check it
  with M5).
- Waiting behind mobile: AI unit 6 of 6, "Tidy diff, merge hint, tag suggestions" (Brief
  e5ac908b, 44fbef70; tidy and tags need boards first).
- The responsive web pass is merged (PR #25, 2026-11-16), so M4 may edit apps/web.

### Mobile (owner, 2026-11-15)

- Android only for now. APKs are built on this PC with `expo prebuild` + Gradle (EAS local builds
  don't run on Windows; no cloud builds), as release APKs signed with the owner's own keystore,
  kept outside the repo (location in `CLAUDE.local.md`). iOS stays possible but isn't built or
  tested.
- QA on the owner's phone over adb with built APKs only (never Expo Go / Metro), per CLAUDE.md.
- Google Keep Takeout import runs on the web first (Settings → Data → Import takes the Takeout
  .zip); the importer lives in packages/core so the phone can get the same row later. Labels →
  tags, checklists, pinned, archived, colours → nearest of the five tints, created/edited dates
  kept. Images, drawings and voice recordings are left out (no image storage yet) and the
  preview/result says how many notes had them.
- First APK for daily use = M1–M5 (sign-in + device policy, Keep-like notes, offline, share
  sheet; Keep import on the web alongside). Then Docs, Vault/Envs, Ask/Find/Research as their
  own units, then the widget; reminders only after the owner says go.
- Phone boards APPROVED as drawn (owner, 2026-11-15, PR #23), including the proposed copy
  ("Continue", "Scan the code", the scan hint, the signed-out line, "Unlock Cache" / "Use
  password" on the fingerprint prompt, the share card with Cancel / Save, the "Import is on the
  web for now" row). Dock holds Notes, Search, Settings until other units ship. No first-run
  policy screen: the phone starts on the web's defaults and changes them in Settings → This
  phone. Conflict view stacked ("This phone" above the other device), changed lines tinted warn /
  good as on desktop. Orchestrator defaults: "Make it a doc" stays in the phone menus (the doc
  shows on the web until Docs ships on the phone); the signed-out line stays on Connect.
- Orchestrator defaults: the local copy on the phone is SQLite (expo-sqlite) behind the same
  storage interface as the web's IndexedDB; the vault key and session live in Keystore
  (expo-secure-store), never in plain storage.
- Owner, 2026-11-15 (M1): Android package id `app.cache.mobile` (permanent). Fonts: static Geist
  TTFs (v1.9.2, OFL) in `design/fonts/static/`, embedded at build time. While the owner is away
  from the phone, QA runs on an Android emulator on the PC (x86_64 image, same built APK over
  adb); the owner's phone takes over when they're home. Agents never sign in (no owner
  password): QA covers pre-sign-in flows on the emulator; signed-in flows wait for the owner.
- Owner, 2026-11-16 (after the M1 audit): QR scanning decodes on the phone with jsQR, no Google
  ML Kit / Play Services in the APK (no telemetry). When Cache goes to the background it shows a
  cover (the app background with the Cache mark) so the app switcher thumbnail hides notes;
  screenshots inside Cache stay allowed (no FLAG_SECURE). On the phone, "Lock after" counts from
  the last use even across restarts (unlike the web), so swiping Cache away can't skip the lock.
- Orchestrator defaults (M1 fixes): fingerprint requires strong (Class 3) biometrics; the
  fingerprint only gates opening the app in M1 (the secrets unit binds the data key to a Keystore
  key invalidated by new enrolments); no HTTP disk cache on the phone and the cache dir is wiped;
  a known-answer Argon2id self-test at boot (Change password refused if it fails); network
  timeouts on config/restore; Change password's "Use" fills the first field only, like the web;
  unexpected sign-in errors show "Can't reach the server." instead of crashing; a denied camera
  permission returns to the server step silently.
- Carry-overs from the M1 audits (for later mobile units): M2's editor must count typing as
  activity for "Lock after" (only touches count now); the 15 s first-byte limit on every client
  call must be lifted for `ai` streams before M8; a failed Argon2id self-test shows "Could not
  reach the server" on Change password (needs owner copy if it ever matters); Disconnect while
  offline doesn't revoke the session on the server (nothing queued); the JS app-switcher cover is
  likely too late on Android ≤ 12 (the native flag covers 13+); the QR scanner was never run on a
  device (only reachable when signed out) — test it on the emulator or the next sign-in.
- Owner, 2026-11-17 (M2): "Add tag…" on the phone is a small popover growing from the menu row
  (⋯ sheet or long-press menu), one field with a leading `#`, no placeholder, existing tags as
  suggestions (same as the desktop decision). Orchestrator defaults: restoring a trashed note that
  came from Archive toasts "Moved back to archive" on the phone (the web still says "Moved back
  to notes" — fix the web to match); no APK for daily use before M3 (the in-memory store loses
  unsynced edits on process death; drafts in the encrypted store are the safety net meanwhile).
- Owner, 2026-11-17 (M3): the phone's SQLite copy is encrypted with SQLCipher (expo-sqlite), its
  random key in Keystore (expo-secure-store); a wipe deletes the file and the key. Until M7 the
  phone keeps only the wrapped data key from the secrets (for the offline Password check); vault
  and env ciphertext rows join the copy with M7.
- Owner, 2026-11-18 (M3): a refused note gets "Try again" / "Discard" as the first rows of both
  the ⋯ sheet and the card's long-press menu; the dot's caption hides after 4 s (a second tap
  within that time opens the conflicted/refused note or Settings → Connection); "Keep this
  phone's" toasts "Kept this phone's version" — owner, after the phone test: no Undo on the side
  buttons, as on the web (only "Merged both" and "Kept your picks" offer Undo). Orchestrator defaults: going to the
  background with text in the capture bar saves it as a note and closes the bar; a doc in
  conflict sends the dot's second tap to Settings (docs don't open on the phone until M6).
  Owner, same day: a local copy damaged for good keeps Disconnect on "Couldn't save. Copy your
  text." (as the web); signing the phone out from another device clears it. No new copy.
- M3 built on `feat/mobile-offline` (2026-11-17/18): SQLCipher store behind a small driver
  (`apps/mobile/src/features/sync/sqlite/*`, contract tests on `node:sqlite` against the memory
  store), one serial runner (`BEGIN IMMEDIATE` per write, rolled back and refused once closed or
  wiped), `PRAGMA key` first + `cipher_version` check (no plaintext file possible), memory fallback
  when the file can't open (drafts stay; Disconnect then takes the unreadable-copy path); wrapped
  key refreshed at register, heartbeat and sync start; wipe overwrites the Keystore key first,
  then empties, closes and deletes the file; a removed phone always starts fresh on sign-in.
  UI: dock dot (board 17), stacked conflict view (board 18), live resubscribe on foreground and
  network return (the fixed-topic revoked listener waits for the old channel to leave), refused
  rows. Conflict helpers shared with the web moved to `packages/core/src/conflict/*` (web files
  are thin wrappers; behaviour compared line by line). Draft keeper fix in core: a durable store
  clears a draft only if its text is what was saved (web too). One Opus audit (2 major, 7 minor;
  fixed except accepted limits below), three re-audit rounds plus one the owner approved (all
  fixed), one Haiku phone QA pass (9/9), orchestrator device tests. Sweep uses `pulledOnce` (set
  only by a completed full pull); removals write a `cache-wiping` marker that survives the
  key-value wipe; the copy key is revoked before the key-value wipe; the devices topic has one
  app-wide pending removal that announce and listen both wait for.
- Verified on the owner's phone (2026-11-18): restart persistence, offline edit surviving a
  force-stop, offline open (this phone opens without asking), offline search ("Offline · exact
  words"), Disconnect guard (Cancel only), back-online sync, dot captions and second tap, capture
  → Back → Back and capture open → Home both reach the server, offline vs server edit of one line
  → card mark + warn dot → stacked view → untick → "Keep selected" → "Kept your picks" + Undo →
  server has the pick, a remote edit into an idle open note, typing while a remote
  non-overlapping edit arrives (both kept). Signed-in web loads after the core move. On the final
  build (2026-11-18): a same-line clash → "Keep both changes" → this phone's line first, then the
  other's, on the server → "Merged both" + Undo → Undo brings the stacked view back; "Keep this
  phone's" → "Kept this phone's version" (no Undo, like the web's side buttons) → server has it.
- Not verified on a device (M3): the SQLite file's bytes (release builds aren't debuggable;
  durable restarts + the `cipher_version` gate stand in), the "Updated on another device" hint
  (the 300 ms save closed the window), "Keep <other>'s", instant remote sign-out after a few background trips and a kill mid-wipe (both sign the phone
  out; agents can't sign in again), the offline Password policy and its backoff (this phone opens
  without asking), a real second-device name in the conflict view (the test edit came from SQL,
  so it showed the fallback "Other device").
- Accepted limits (M3): the offline password wait follows the device clock, as on the web; drafts
  of M2-build installs that upgraded before the sweep fix may have been dropped; after a failed
  SQLite open Disconnect stays blocked until Cache restarts; base-less drafts of notes deleted
  elsewhere stay in the key-value store (housekeeping only); the M2 "Add tag…" writes `#tag` into
  the body and "Delete forever" has no confirm (unchanged, not M3).
- M1 build facts: Expo SDK 58, RN 0.88, Gradle 9.4.1 on Android Studio's JBR (Java 25);
  react-native-quick-crypto gives WebCrypto + native Argon2id; react-native-mmkv (AES-256, key in
  SecureStore) is the synchronous store for the session and device settings; APK arm64-v8a by
  default (`CACHE_ABIS` adds x86_64 for the emulator).

### Mobile — what the shared code needs on React Native (mapped 2026-11-15)

- Already injectable: `LocalStore` (`core/sync/localStore.ts`, web impl `idbStore.ts`; mobile
  writes a SQLite one with the same atomic `mutateQueue`, `memoryStore.ts` is the test oracle),
  `EngineDeps.lock` / `broadcast` (mobile uses the default mutex, no broadcast), the
  `SecretsCopy` / `OwnCopy` providers, `AuthOptions.fetch` / `storage`.
- Traps: `auth.ts`, `devices/local.ts`, `devices/contact.ts`, `secrets/localCheck.ts` read
  storage synchronously, so mobile needs a synchronous key-value store (MMKV, its encryption key
  in Keystore) or a preloaded cache; `ai/local.ts`, `ai/offlineChats.ts`, `ai/own/settings.ts`
  use `globalThis.localStorage` directly and need the same injection. The supabase session
  (`cache-session`) is a secret and can exceed SecureStore's 2 KB limit.
- Crypto calls the global `crypto` directly (AES-GCM, importKey/exportKey, HMAC for TOTP,
  getRandomValues, randomUUID); a native WebCrypto (react-native-quick-crypto) covers it.
  Argon2id is pure-JS `@noble/hashes` (synchronous, m 64 MiB, t 3 for the vault; m 19 MiB, t 2
  for sign-in) and will be slow on Hermes: measure in M1, and if too slow add a backward
  compatible injection point in `packages/crypto` for a native Argon2id. Params are stored with
  each wrap and must not change.
- `TextEncoder` runs at module load in `crypto/dataKey.ts` and `secret.ts`: polyfills load
  before the first `@cache/core` import. Also missing on Hermes: `URL` getters, `structuredClone`,
  `AbortSignal.any`, `DOMException`, `crypto.randomUUID`; streaming `fetch` bodies for
  `ai/stream.ts` (use `expo/fetch`).
- The web's "nothing" policy keeps a non-extractable CryptoKey in IndexedDB; the phone keeps the
  raw data key in Keystore instead (behind biometrics for the fingerprint policy), and
  `core/secrets/session.ts` needs a way to start a session from raw bytes.
- Web-only logic the phone needs (move into core): `masonry.ts` (shortest column),
  `cardBlocks.ts`, `ruleRow.ts` + the `---` regex, `noteText.ts`, `noteFilters.ts`, lock rules
  (`idleRules`, `secretsRules`, `policySync`, `reaskText`, `revokedCheck`, `signInWipe`),
  conflict view logic, sync glue (`dotState`, `firstPull`, `unsynced`, …), search fallbacks.
  While the responsive web session is open, these are added to core and the web files are
  pointed at core only after that session's PR is merged (one small follow-up), so the two
  sessions never edit the same web files.
- `@cache/tokens/native` already exports React Native-shaped tokens (needs `npm run build -w
  @cache/tokens` first); font weights must be strings, tracking in px, shadows as elevation.
- DONE 2026-11-15 (PR #19 merged, web deployed 20261115124542): AI unit 5 of 6, "Offline AI" (Brief 82265f53), branch `feat/ai-offline` from main
  81e598c. Scope per CLAUDE.md "Offline": embeddings sync down with the notes, and a device's own
  Ollama for Ask/Research/Find/meaning search while the server is away. No board draws it yet:
  first map the offline paths against the gaps, draw the boards on `docs/ai-offline-boards`, ask
  the owner, build only after the boards are approved.
- Status 2026-11-15: boards approved (PR #17); built on `feat/ai-offline`. Core: own Ollama client
  (localhost only on web, `redirect: 'error'`), IndexedDB `cache-local` v3 stores `pieces` and
  `piece_items` (vectors + chunk text, per-item hash/model/piece count), vector sync from the
  `embeddings` table (light list, diff, batches of 50 ids, paged until empty, aborted and cleared
  when the setting goes off in any tab), local fusion matching `ai_pieces`/`search_all` (RRF 60,
  top 50, distance < 0.68), words side over every eligible local row with the server's
  `buildTsq` rule for Ask/Research (Ctrl K keeps its every-word rule), Ask embed input like the
  server (1,000 chars, 3 s). Web: Settings rows and states, Ctrl K "by meaning on this computer",
  local Ask/Find/Research with the drawn steps and "Answered on this computer", offline chats in
  localStorage `cache-ai-offline` pushed later (client UUIDs, update on Try again, wipe epoch
  guard), model popover offline (per-chat pick in memory only). Migration `ai_offline`
  (`ai_turns.local`) applied 2026-11-15 after a dry run. Opus audit (13 findings) and re-audit
  fixed; Haiku QA with a fake Ollama (owner chose fake fetch only, no real local Ollama).
  Verified by the orchestrator in the browser: offline Ask with sources, push with `local = true`,
  setting off clears the vectors.
- Accepted limits (unit 5): a note edited offline drops out of Find's meaning side until the next
  vector sync (Ask still finds it by words); an offline model pick is forgotten on reload; an
  offline-made chat shows the server's default model once back online; switching the setting off
  deletes the vectors, so meaning search offline waits for the next online sync.
- DONE 2026-11-13: AI unit 4 "Tools (MCP)" on `feat/ai-tools` (Brief e2c11a64). Built: migration
  ai_tools (`ai_mcp_servers` with vault-sealed token, cached tool list, per-tool overrides and
  "On for new chats"; `ai_chats.tools`; `ai_turns.tools` steps and state 'waiting';
  `ai_tool_pending` written only by the function with the service role, owner may read all but
  `state` and delete); MCP client in the `ai` function (streamable HTTP with session id, legacy
  SSE fallback, 20 s per call, results clipped to 4,000 chars) over an owner fetch that allows LAN
  but never loopback, link-local or metadata hosts and no cross-origin redirects; a tool loop for
  Ask and Research (8 calls, tool definitions and results fitted to the context window, stops
  offering tools near the request cap; a call runs without asking only when the override says so
  or both the live and the saved tool list mark it read-only); approvals pause the run, the
  stored call is consumed once (`delete … returning`) and a forged or used id gets `not_found`;
  op `mcp_tools`. Client: Settings → Tools (MCP) rows, Add a server and Server tools sheets,
  popover switches + "This model can't use tools.", chip "N tools", tool steps (fold with
  arguments and result), "Calling …", approval card, grey Denied/failed/Skipped steps, Tools
  source group, Recent "Waiting for your OK"; a stale tab's Allow re-reads the chat instead of
  saving over it. Server: homeserver MCP HTTP mode (user unit, loopback, bearer token) behind a
  third Cache proxy listener. One Opus audit (13 findings, all fixed), one Haiku QA pass, verified
  live by the orchestrator with homeserver: read-only call, approval card after reopening from
  Recent, Allow once, Deny, Stop, forged id, token stored as ciphertext, logs clean.
- Also verified live 2026-11-13: Research with tools (tool step after the web steps, Tools source
  numbered after the pages; gemma4:e4b calls a tool in Research only when asked fairly directly),
  the "Skipped homeserver · secrets are locked" step, and the Add a server unlock view (lock form
  in the sheet, Cancel keeps the fields, nothing saved).
- Not verified live (unit 4): a model without the tools capability (both installed models have
  it), the legacy SSE transport (no such server here), secrets locking between the pause and
  Allow, a successful unlock from Connect followed by the connect (unit-tested; needs the owner's
  password).
- DONE 2026-11-12: AI unit 3 "Research" on `feat/ai-research` (Brief df63ff8c, 2570c48d,
  d309c98f). Built: `ai` research mode (notes first; up to 5 queries planned from the questions
  alone, sent ~1.5 s apart to the server's SearXNG with brave,wikipedia; up to 8 pages read from
  12 candidates through the shared SSRF guard in `supabase/functions/_shared`; linear-time HTML
  text extraction; cited write-up with a `##` heading in the question's language; continues
  across requests with a byte-checked resume up to ~10 min); migration ai_research
  (`ai_settings.web`, `ai_chats.web`, `ai_turns.mode`, `ai_turns.research` step facts); status
  and settings carry web access. Client: Ask | Research | Find, live steps with foldable queries,
  "Read X of N pages", grey miss steps, Notes / Web source groups (Research lists only cited
  notes), web rows as new-tab links, headings and combined/range citation markers, Stop + model
  pill while researching, Web access in the chip (saved per chat) and Settings → AI, kept research
  questions remember the web choice. Server: SearXNG listener in the Cache proxy, `SEARXNG_URL`
  in the functions container. Three Opus audits (all findings fixed), one Haiku QA pass,
  verified live by the orchestrator (web run with 7 pages read, failure path with "Couldn't
  reach SearXNG", French question answered in French, links target=_blank + noopener).
- DONE 2026-11-12: AI unit 2 "Ask + Find" on `feat/ai-ask-find` (Brief 2570c48d, 57499930,
  d309c98f, 55600dec, 11b5d0c4, 82265f53 part, ab7b0225). Built: `ai` ops `models`, `ask` and
  `pull` (server-sent events through functions-js; Stop aborts up to Ollama; 380 s caps under the
  edge worker's 400 s wall limit; a pull continues across requests and stops after two windows
  without progress or 60 min); migration ai_chats (`ai_pieces` piece-level hybrid retrieval with
  the doc asked about first, `ai_index_total`, `ai_chats`/`ai_turns` owner-only RLS); prompt with
  numbered, escaped `<source>` blocks per note/doc, "cite only 1..N", sources treated as data, no
  tools; window plan at 2.5 chars/token with a share kept for sources; proxy opens /api/chat and
  /api/pull. Client: Ask/Find/thread/kept pages, live steps, streaming caret, thinking fold,
  citations as badges (unknown numbers dropped), Sources, Save popover (note/doc, Undo for notes),
  Copy, Try again in place, follow-ups with history in a byte budget, Recent (kept questions
  first) and Ctrl K Chats, model chip (capability-driven reasoning, context limits, pull, Make
  default), Ask about this (doc button, selections inside notes/docs only), answers keep running
  after leaving, needs-server only when nothing arrived. Two Opus audits (all findings fixed), two
  Haiku QA passes, verified live by the orchestrator (answers in ~5 s warm, citations, Save +
  Undo, reasoning fold, Find, Escape with popovers).
- DONE 2026-11-12: AI unit 1 "Connection + index" (Brief d031028c; ab7b0225 and 55600dec partly)
  on `feat/ai-connection-index`, PR open. Built: owner-only `ai` edge function (status, embed,
  catchup, search, settings, warm) reaching the server's Ollama through `cache-ollama-proxy`;
  migrations ai_index, ai_index_marks, ai_index_retry (ai_settings, chunk text on embeddings,
  ai_marks with failures and 24 h retry, forget triggers on edit/trash, hybrid `search_all` with
  RRF k = 60 and a 0.68 cosine cutoff); embeddinggemma chunks by heading (~2,000 chars, ~240
  overlap); client: indexing ~10 s after a confirmed save through one queue, catch-up on open /
  unlock / online under a `navigator.locks` lock, Ctrl K hybrid with word fallbacks, warm-up when
  the palette opens; Settings → AI rows (Ollama, Default model, Default context, Search model).
  Three Opus audits (all findings fixed), Haiku visual QA, verified live by the orchestrator:
  indexing after a save and after an edit, meaning matches across English/Polish ("server login
  details" → "serwer"), nonsense returns nothing, 40–60 ms warm searches, QA note deleted.
- DONE 2026-11-12: Settings rows unit (Brief 69b0799e, 33b3a5ce), PR #7 merged into main and
  deployed (it replaced #6). Built: Lock after (all tabs, persisted
  explicit lock, fresh open follows Opening Cache, sleep-aware), Secrets stay open for, Clear copied
  secrets after, Offline for longer than + "Confirm it's you", device settings mirrored to
  `devices` (migration device_settings), Show QR (qrcode-generator, lazy), Theme, Change password
  (generator, weak + mismatch lines; signs out every other device; session-ended devices keep
  their copy, removed devices wipe via the `device_revoked` check; sign-in never wipes before the
  password is accepted; owner marker against a rebuilt instance). Three Opus audit rounds, all
  findings fixed. Verified in the browser by the orchestrator (rows, confirm sheet, QR, sheet
  states, idle lock, server mirror) and live by the owner: password changed 2026-11-12, key
  re-wrapped in the same second, the other two sessions ended.
- Smaller open items: the docs slash-command menu board, link title pruning, Ctrl K palette keeps
  the last query (Brief 26d4bfb3), 600 px dock overlap (Brief 8b4434e3).
- Not verified live: an Opening Cache = Nothing device staying locked after reload (unit-tested
  only; this pane asks for the password), a removed-while-closed device wiping (needs a second
  device), Windows Hello paths.
- DONE 2026-11-11: setup key unit (Brief 9de2c177), PR #5 merged and deployed. Built: "Setup key" field with QR read from paste/drop/"Choose an image" (jsQR, local),
  `www.` dropped from names taken from a website (one `stripWww` rule in core), the hint/error no
  longer shifts the input, the login detail stays in view on long lists. Two Opus audits, all
  findings fixed; verified in the browser by the orchestrator with fake QR images (paste, drop,
  picker, Firefox "Copy Image" paste, Office text paste left alone, errors, glow, sticky pane,
  saved title without www., detail keeps "One-time code").
- Not verified live yet (carried over): offline reload with the Password policy, remote sign-out of
  a second device, env offline read, the new-version prompt (should show after this deploy). Not
  tested: a rotated phone-photo JPEG of a QR (header size vs EXIF orientation).
- Offline sync unit (PR #4) is merged; its details are in git history and the decisions below.

## Built (web, live at the owner's web address)

- Checks: typecheck, lint, test (about 1,430 tests on 2026-11-11), build — all green.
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

- Find, shortcut label, doc motion (2026-11-15, owner): Ctrl F (Cmd F on a Mac) opens the Search or ask palette on every screen and stops the browser's find bar; Ctrl K stays plain search. With a note or doc open, Ctrl F scopes it: the first group lists matches inside it (one row per line, match highlighted, snippet), the usual groups follow, and the selected text becomes the starting query; picking a row closes the palette, puts the caret on the match and tints the line like a cited passage; Escape returns focus to where it was. Group labels "In this note" / "In this doc" are the orchestrator default. The single key F (focus mode) is unchanged. The shortcut is shown as a symbol plus key (`⌘ K` on a Mac, `⌃ K` elsewhere) everywhere it is displayed, in the app and the prototype. A doc page grows from the card or row that opened it (about 220 ms, app ease) and shrinks back (about 140 ms); with no origin (link, history, reload, new doc) it rises in from its centre; no movement with reduced motion.

- Notes cards (2026-11-15, owner: long lists expand forever, only the last list shows, `---` stays dashes): cards show the body in note order with each checklist where it sits, `---` as a thin rule (also in the open note when the caret is elsewhere), and the body is capped at 320 px with a 48 px fade (default, no "show more").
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
  Checklist boxes on cards (conflicted or not) no longer toggle from the grid (owner, 2026-11-15): a click on them opens the note like the rest of the card; boxes are ticked inside the note. If the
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
- The status dot overlays the last dock item's right padding; the pill keeps an even 4 px padding
  like the board (owner, 2026-11-12) and nothing moves.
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

### Setup key field (owner, 2026-11-11, Brief 9de2c177)

- Login edit form: the TOTP field reads "Setup key", placeholder "Key or link from the site". The
  detail view keeps "One-time code" with the live code and ring.
- QR from a screenshot: bundled jsQR (Apache-2.0, lazy-loaded only when an image arrives, credited
  in the third-party licences); decoding happens in memory on the device, no network, the image is
  never stored.
- Look: a faint line under the empty field "Or paste or drop a screenshot of the QR code."; dragging
  an image over the form brightens the field's border; image paste works anywhere in the form.
- No usable QR: inline under the field, muted red like "Not a valid key": "No QR code found in this
  image." or, for a QR that isn't a TOTP setup key, "This QR code isn't a setup key."
- Success: the field gets the whole otpauth link (keeps digits/period/algorithm) and replaces any
  key already there; Escape still cancels the edit; title and username are untouched.
- Owner, same unit: names Cache derives from a website drop a leading "www." (empty title →
  host, the list's host line, import titles). The stored URL and typed titles are never changed;
  existing titles are left as they are.
- Owner after QA: the hint/error line must not raise the setup key input (it only adds space
  below); an image icon button in the field ("Choose an image", like the password field's dice)
  opens a file picker for the QR screenshot; the login detail pane stays in view while a long list
  scrolls.
- Owner after the audit: jsQR loads when the login edit form opens (still its own chunk, never on
  other screens), so a tab opened before a deploy or used offline can still read a QR.

### Settings rows (owner, 2026-11-11 late)

- Lock after (drawn: 5 minutes / 15 minutes / 1 hour / Never, default 15): an idle lock on a
  device whose Opening Cache = Nothing asks for the password, like Lock now. "Away" = no key,
  pointer or scroll in any Cache tab of this browser; then every tab locks; waking from sleep past
  the limit locks at once; Lock now also locks every tab. The lock screen's "Locked after 15
  minutes away." follows the setting.
- Secrets stay open for (drawn: 1 minute / 5 minutes / 15 minutes, default 5): hidden when Showing
  passwords and envs = Nothing. "They lock again after N minutes." follows the setting.
- Clear copied secrets after (drawn: 15 seconds / 30 seconds / 1 minute, default 30): the
  "clears in …" toasts follow the setting ("clears in 1 min").
- New per-device settings are stored on the device and mirrored to its `devices` row (one
  migration, with column grants), like the password-interval row.
- Offline limit row: label "Offline for longer than", hint "Secrets ask for the password once this
  computer hasn't reached your server this long.", options 3 days / Week / 2 weeks / Never,
  default Week, placed right after "Ask for the password anyway every". Any change asks for the
  password in a small sheet like Disconnect: title "Confirm it's you", one password field, ghost
  Cancel + primary "Confirm"; Cancel or a wrong password puts the select back.
- Password change: the "Change" pill opens a sheet "Change password" with Current password, New
  password (dice generator + eye), New password again; ghost Cancel + primary "Change". A weak new
  password shows "This password is weak." but is allowed. Which devices are signed out and the
  row subtitle: see the 2026-11-12 bullet below (every other device).
- Show QR: a popover grows from the pill with a QR of the server's full https address on a light
  tile and the address in mono underneath; the Add a device hint gains "Or scan the code." Encoder:
  a small MIT library, lazy-loaded when the popover opens, credited in the notices.
- Appearance → Theme (System / Light / Dark segmented) is built in this unit.
- Change password sheet details: the weak line looks like the vault warn line (warn icon + warn
  colour); the generator's button there reads "Use"; success toasts "Password changed"; differing
  new passwords show "The passwords don't match." under "New password again" (muted red, after
  leaving the field or pressing Change) and Change waits until they match. The "Confirm it's you"
  field is labelled "Password".
- Password change signs out EVERY other device (GoTrue ends all other sessions on a password
  update; owner accepted 2026-11-12). Row subtitle: "One password for every device. Changing it
  signs out your other devices." A device whose session ended this way keeps its local copy and
  unsynced edits (they sync after it signs in with the new password); only a device removed in
  Settings → Devices (revoked row) wipes its copy, as before; a closed device learns it was removed
  through the `device_revoked` check as soon as its session is refused.
- Lock after vs a fresh open (orchestrator default, per "home PC asks for nothing"): a fresh open
  after the browser was closed follows Opening Cache only; Lock after covers being away while Cache
  stays open, a reload or a tab that slept. An explicit lock (idle or Lock now) survives reloads
  and new tabs.
- Defaults taken (orchestrator, told the owner): new durations apply from the next unlock/copy;
  the typing extension of the secrets window stays; the offline limit covers secrets only;
  password change success toasts "Password changed"; offline it shows "Could not reach the
  server"; option label stays "Biometrics" on the web; AI, Tools (MCP) and Export are later units.
  Also: unlocking one tab unlocks the others; migration columns use 0 for "Never"; a broken
  password change reuses the broken-vault copy ("The vault couldn't be opened with this password.
  Run scripts/setup-owner.mjs on the server to recover."); the Confirm sheet reuses the lock
  screen's errors ("That password doesn't match this instance.", "Too many tries. Wait a minute.").

### AI (owner, 2026-11-12)

- Split into six units, built in order, each its own branch and PR from main:
  1. Connection + index: `ai` edge function, Ollama proxy, Settings → AI rows (Ollama, Default
     model, Default context, Search model), vault/env exclusion, embeddings, hybrid `search_all`,
     hybrid Ctrl K (Brief ab7b0225, 55600dec status, d031028c).
  2. Ask + Find: Ask/Answer boards, streaming, numbered citations, Save as note / Copy / Try again
     / Follow up, model chip (model, context, reasoning, Make default, pull), Find by meaning,
     Ctrl K Tab, Ask about this doc, needs-server + kept question (2570c48d, 57499930, d309c98f,
     55600dec pull, 11b5d0c4, part of 82265f53).
  3. Research: SearXNG through the server, steps, write-up, the Web access row (df63ff8c).
  4. Tools (MCP): Settings → Tools, chip toggles, writes ask first (e2c11a64; needs an Add-server
     board).
  5. Offline AI: own Ollama on a device, embeddings synced down to the local copy (82265f53).
  6. Tidy diff, merge hint, tag suggestions (e5ac908b, 44fbef70; tidy and tags need boards).
- Reaching Ollama: the browser never talks to Ollama. An owner-only `ai` edge function (same auth
  as `link-title`) calls Ollama through a small nginx proxy container on the Cache stack's
  network (the server's Ollama runs on the host). The Ollama address is set on the server and
  shown read-only in Settings.
- Default chat model: gemma4:e4b (already on the server). Model lists show what Ollama really has.
- Search model: embeddinggemma (768 dims, fits the existing `embeddings.vector(768)` column; uses
  its task prefixes for queries and documents).
- Indexing: about 10 s after a note/doc syncs, the client asks `ai` to embed it (skipped when its
  content hash is unchanged); on app open one catch-up pass embeds anything stale. The server's
  Ollama does the work once.
- Chunking: short notes are one piece; docs and long notes split at headings, then paragraphs, up
  to ~500 tokens with ~60 overlap; each piece keeps its title and heading path.
- Notes are indexed as they are (owner's choice, no masking of secret-looking lines). Only vault
  and env values (ciphertext) are excluded — they never reach the index, prompts or logs.
- Ctrl K waits for one hybrid query (words + meaning); if the meaning part takes over ~800 ms or
  Ollama is down, word-only results show. Nothing shifts after the list appears.
- Embeddings stay on the server in unit 1; the offline AI unit adds them to the local copy.
- Settings → AI when Ollama can't be reached: grey dot + "Not reachable" (MCP "Off" style); search
  quietly uses words only meanwhile.
- Search model hint while building: "Indexing · 120 of 412" (notes and docs together), then the
  drawn "412 notes indexed · up to date"; with Ollama down "412 notes indexed · 3 waiting".
- The Web access row waits for the Research unit.

### AI unit 2 — Ask + Find (owner, 2026-11-12)

- Boards approved as drawn (PR #10): Ask, Answer, Ask streaming, Thinking, Find, Offline,
  Offline · back, No match, Stopped, Save, Ask about, Model, Model pull, the Recent list under
  Ask and the Chats group in Ctrl K. Copy as drawn, incl. "Recent", "Chats", "Writing ·
  gemma4:e4b", "Thought for 12 s", "Needs your server", "Your server is back" + "Ask now", "Not
  from your notes", "The answer stopped.", "Chat deleted", compact ages (2h, 1d, 1w, 1mo),
  "Pulling · 42%". Every question page (threads, Find, offline) has the back arrow; Escape does
  the same.
- Streaming: steps update live (spinner on the current step), the answer streams word by word with
  the blinking caret, Sources + actions fade in at the end; Stop pill while answering. A cold model
  load shows as the live "Writing · <model>" step.
- Chats are saved on the server, listed under the empty Ask ("Recent": question, first answer line,
  age; right-click Rename/Delete; "Chat deleted" without Undo) and as a "Chats" group in Ctrl K.
  Follow-ups add Q/A below in the same thread.
- Offline / Ollama down: the question shows with a faint grey step "Needs your server", kept on the
  device; when the server is back it shows "Your server is back" + "Ask now" — never sent by itself.
- Nothing matched in notes: the model still answers, marked "Not from your notes" (no sources).
- Save: popover from the Save button with switches Question as title / Answer / Citation markers
  [1] / Sources as links, a Note | Doc segment and "Save"; remembers the last choice on this
  device. Only "Saved as a note" gets Undo.
- Citation click opens the source (note sheet, or doc scrolled to the cited section with the
  passage briefly tinted); hover shows the source title.
- Find: notes and docs only, vault left out; the privacy line drops "vault items show by name only".
  No match shows the drawn miss step "Nothing in your notes matched"; when the meaning half fell
  back to words only the header drops "· by meaning, not just words" ("2 likely matches", "1 likely
  match").
- Ask about this (doc button, or "Ask about this" on selected text): opens a normal Ask with that
  doc/selection as context; box only (Recent and suggestions hidden while a context line is set).
  The doc's pieces rank first, then everything else.
- Model chip: hide "web · tools" flags and the Web access / Tools rows until units 3/4. Every
  installed chat model is listed with size and "up to 32k"; the "reasoning" tag shows when Ollama
  reports the model can think; no "fast" tag. The Reasoning segment is disabled for models that
  can't think; Low/High map to Ollama's think levels. Context offers 4k–32k, plus 128k only when
  the model supports it.
- Pull: on success the model joins the list and becomes this chat's model; on failure the row shows
  muted red "Couldn't pull <name>" for a few seconds, then returns to "Pull another model…";
  offline the row is dim and not clickable.
- Reasoning shows as a foldable "Thought for 12 s" line that unfolds to the thinking text (not
  saved).
- Stop keeps the partial answer with its sources and the usual pills (no red line) and saves it.
  Back/Escape while answering leaves the answer running: it finishes and saves into the chat
  (Recent shows it). Any failure (before or mid-answer, timeout, missing model) shows "The answer
  stopped." + Try again; Try again replaces that answer in place.
- Orchestrator defaults: Enter sends / Shift+Enter newline; Copy includes [1] markers + Sources;
  answers read the 8 best-matching pieces; Ctrl K Tab opens Ask and sends the query in Ask mode;
  Recent shows the 5 newest chats (older ones through Ctrl K → Chats); a chat's title is its first
  question until renamed; kept questions and the save choice live in this device's storage and are
  wiped with the local copy; "Ask about this" on text only works on notes and docs, never vault or
  env screens.
- Owner, after the build (2026-11-12): no suggestions under the empty Ask in unit 2 (the board's
  three are sample text; revisit with a rule later). Kept questions sit first in Recent with the
  faint grey "Needs your server" in place of the answer line; clicking opens their page ("Ask now"
  once the server is back). One item reads "Searched 1 note". Find shows the Ask spinner step
  while waiting, then "Searched N notes and docs" once known, until results replace it. Sources
  are numbered per note/doc (several passages of one item share a number). Chat model keep-alive
  is 5 minutes (shared Ollama); the search model keeps 30.

### AI unit 3 — Research (owner, 2026-11-12)

- SearXNG: the server's existing SearXNG (shared with another project, localhost only) is reached
  through a second listener in the Cache Ollama proxy on the Cache stack gateway that passes only
  `GET /search` (JSON) and `/healthz`. Cache asks for the engines `brave,wikipedia` per request;
  SearXNG's shared settings are never changed. Only SearXNG talks to search engines.
- Budget: up to 5 searches and 8 pages read per run (first ~4,000 chars of useful text per page,
  5 s and 256 KB per page, through the link-title private-address guard). The write-up continues
  across requests like pull (380 s per request, up to ~10 min in all).
- Sources: one number sequence, notes first, then web pages, shown in two groups "Notes" and
  "Web". Web rows show title, host and snippet and open in a new browser tab. Each search query
  shows live as a step, then folds into "Searched the web through SearXNG · N queries", which
  unfolds to the queries.
- Failures: a failed part becomes a faint grey miss step ("Couldn't reach SearXNG", "Read 3 of 8
  pages") and the write-up goes on with what it has. Research chats are saved with their steps,
  listed in Recent and Ctrl K like Ask; follow-ups, Save, Copy and Try again work the same.
- Orchestrator defaults (told the owner): Settings → AI "Web access" row is the default for new
  chats, off by default; the chip's "Web access" switch is per chat and Make default saves it; the
  chip shows "web" only while it is on. Web access only affects Research (Ask and Find stay
  notes-only). Web off or SearXNG down: Research runs on notes only with a grey step. Search
  queries are written from the question and earlier questions only — the model writing them never
  sees note text, answers or "Ask about this" context, so nothing from notes reaches the web. The
  live step keeps "Writing · <model>" and the "Thought for N s" fold; answers render `##`
  headings (the write-up opens with one). Follow-ups in a Research chat stay Research.
  Try again reruns the whole run.
- Owner after QA: engines `brave,wikipedia` per request, queries sent ~1.5 s apart (Brave suspends
  the server for 3 min after bursts). Bing was tried and dropped: through this SearXNG it matches
  only the first word with a Polish locale ("home NAS offsite backup" → home.pl pages); Google
  CSE uses the other project's key, Qwant/Google are denied, DuckDuckGo shows a CAPTCHA, Mojeek
  and Startpage aren't enabled there. When Brave is suspended or blocked and nothing came back,
  the step reads "Couldn't reach SearXNG". Research's
  Notes group (and Save/Copy) lists only the notes the write-up cites; the notes step still names
  every note read. Ask is unchanged. Orchestrator default: the write-up uses the question's
  language (a run with no matches answered in Thai).

### Research web search — Cache's own SearXNG (owner, 2026-11-13)

- Replaces the shared SearXNG and Brave above (Brave kept rate-limiting the server's address).
  Cache runs its own small SearXNG container, loopback only, with only `mojeek` and `wikipedia`
  (no API keys; Mojeek switched on although SearXNG marks it inactive). Wikipedia also returns
  articles as results (`display_type` infobox + list), so exact-title articles can be cited and
  read. The Cache proxy's Research listener now points at it and rate-limits `/search` to
  30 a minute (burst 10). The shared SearXNG is untouched. `ai` asks for `mojeek,wikipedia` per
  request (`SEARCH_ENGINES`); searches stay ~1.5 s apart; a search fails only when it has no
  results and mojeek is listed as unresponsive. Verified live 2026-11-13 (4 queries, 8 pages
  read, cited write-up).

### Keep out of AI (owner, 2026-11-12)

- A note or doc can be kept out of AI. The ⋯ / right-click menu of notes and docs gets "Keep out
  of AI" (after Copy text); when on it reads "Let AI read it". Toasts: "Kept out of AI" with Undo,
  and "AI can read it again". A kept-out card shows a small faint eye-off icon in its foot; the
  doc page shows the same icon near "edited …"; the icon's tooltip is "Kept out of AI".
- Scope: AI only. No embeddings; never a source in Ask, Research or Find and never in a prompt;
  "Ask about this" is disabled for it. Ctrl K word search and the notes grid still find it.
- Orchestrator defaults: switching it on deletes that item's embeddings at once; switching it back
  re-indexes it ~10 s later like any edit. The flag syncs like pin (last write wins), as its own
  sync op so a parked text conflict can't hold it back. "Make it a doc" keeps the flag on the new
  doc. A chat started "about" a doc that is later kept out continues without that context.
- Known limits (accepted by the orchestrator, tell the owner): answers and chat sources saved
  before the flag was set keep their text and snippets; a selection-based "Ask about this" chat
  keeps the text it started with; an embed already running when the flag flips sends the text to
  the embedding model once but stores nothing.

### AI unit 4 — Tools (MCP) (owner, 2026-11-12)

- Server facts (checked 2026-11-12): gemma4:e4b and qwen3:8b both report the `tools` capability
  in Ollama `/api/show` (Ollama 0.40). The owner's homeserver MCP is a stdio process on their PC
  that reaches the server over SSH, so the server can't call it as is.
- Transport: URL servers only (streamable HTTP, legacy SSE as fallback), called by the `ai`
  function on the server. Owner-added URLs may be LAN/private addresses (trusted owner config,
  like `SEARXNG_URL`), never link-local/metadata addresses, no redirects to another host.
  Command (stdio) servers come later with the desktop app. Homeserver gets a small HTTP mode
  running on the server (outside this repo).
- Tokens: encrypted on the device with the vault data key and stored as ciphertext on the
  server's row; the browser decrypts and sends the token with each request (TLS); the function
  uses it in memory only and never logs or stores it. A server with a token needs secrets open
  on that device (its policy).
- Writes: every tool asks first unless the MCP server marks it `readOnlyHint`; the owner can
  override per tool in the server's tool list (Ask first / Don't ask). The run pauses with an
  approval card in the thread (tool + arguments): Allow once / Deny. It continues in a new
  request like the Research resume. Deny becomes a grey miss step and the answer goes on.
- Scope: Ask and Research may call tools, Find never. Chip switches per chat; a Settings switch
  per server is the default for new chats (Make default saves it); off by default. The chip flag
  counts enabled servers ("2 tools"). Up to 8 tool calls per run, 20 s each, results clipped to
  ~4,000 chars, numbered after notes and web in a "Tools" source group. Tool calls (name,
  arguments, clipped result) are saved with the chat.
- Boards approved as drawn (PR #14).
- Edge egress (checked 2026-11-12): the edge functions container reaches the Cache gateway, the
  server's LAN address, other LAN hosts and the internet; host services bound to loopback are
  not reachable from it.
- Homeserver (owner, 2026-11-12): its HTTP mode runs on the server as a user service, runs its
  commands locally (no SSH), binds to loopback only and checks a bearer token; a third listener
  in the Cache proxy on the Cache gateway forwards only `/mcp` to it. All 12 tools are exposed
  and stay read-only (`server_exec` is a fixed allowlist of diagnostics, not a shell); the owner
  can flip any to Ask first.
- A pending approval waits until answered (no expiry). A follow-up, Try again or Stop in that
  chat counts as Deny. The server accepts a decision only for the call saved on that turn.
- Removing a server leaves old chats as saved (tool name, arguments and clipped result stay).
- Owner, 2026-11-13 after the build: with a token typed while secrets are locked, Connect stays
  enabled and opens this device's secrets unlock first, then connects (no new copy): Connect
  swaps the Add sheet's body for the existing "Vault is locked" form (Hello + password); success
  connects with the typed fields kept, Cancel returns to the fields (board drawn first). The
  homeserver HTTP mode is committed on its own branch in the homeserver workspace (mcp/ only).
  Web search: Cache gets its own small SearXNG (Mojeek + Wikipedia, no keys) behind the Cache
  proxy, the shared one untouched — its own unit after this one.
- Orchestrator defaults (tell the owner): a server with a token isn't probed while secrets are
  locked (no status shown); Connect stays disabled when a token is typed while secrets are locked
  or the name is taken (no new copy — open the question below); the approval card leaves out
  "This tool can change things on …" for a read-only tool set to Ask first; a server that is on
  can be switched off while unreachable; the tool step fold starts closed; a tool step's summary
  is the first line with 3+ letters/digits (whitespace collapsed, JSON key quotes stripped);
  Research lists every tool result in Sources; Save/Copy list a tool source as `server.tool`;
  text a model writes before a tool call stays in the answer, separated by a blank line.

### AI unit 5 — Offline AI (owner, 2026-11-13)

- The web app may use an Ollama on this computer while the server is away (desktop reuses it
  later). From the https web address the browser can only reach it at localhost; the owner sets
  `OLLAMA_ORIGINS` to the Cache web address; Chrome may ask once for local-network access. Off by
  default.
- Embeddings sync down only to a device that has its own Ollama with the search model
  (embeddinggemma); removing the setting deletes them. Other devices stay words-only offline.
- With this computer's Ollama set and the server away, Ask and Find answer on this computer at
  once from the local copy. Research runs on notes only with grey steps for web (and tools).
  Questions kept earlier still wait for "Ask now".
- A local answer is marked twice: the live step "Writing · <model> · this computer", and a faint
  "Answered on this computer" line above Sources on the finished answer (saved with the chat).
- Orchestrator defaults (tell the owner with the boards): the device Ollama is used only while the
  server can't be reached (the server always wins when back); its address lives on this device
  only (not mirrored to `devices`); on web only localhost / 127.0.0.1 / [::1] addresses; vectors
  are pulled only for items not kept out of AI and not trashed, for the server's search model, and
  dropped locally when an item is kept out; they live inside the local copy and follow its wipe
  rules (sign-out, removed device, other server); a password change wipes nothing, as for notes;
  chats answered offline are saved on the device and pushed to the server when it is back; no
  tools/MCP and no web search offline; vault/env values never reach any Ollama.
- Boards approved as drawn (2026-11-13, PR #17): Settings "Ollama on this computer" (on/ready,
  off, not reachable + `OLLAMA_ORIGINS` hint, missing search model + Pull, pulling, getting
  ready), This computer · writing / answer, Research · this computer ("Web needs your server",
  "Tools need your server"), Find · this computer / offline, Ctrl K "Offline · exact words" /
  "Offline · by meaning on this computer" (the Ask Tab row stays), Model · this computer ("On
  this computer", Web/Tools/Make default dimmed with "Needs your server", no pull row). Offline
  Ctrl K leaves out Chats and Vault.

### Responsive web (owner, 2026-11-15, Brief 8b4434e3)

- Goal: the web app stays usable at phone width (360–430), split screen (500–900) and tablet
  (768–1024). 1024 px and wider must not change: every new rule sits in a `max-width` query
  below 1024; existing 900/1180 rules stay.
- Audit (4 Haiku testers + a static CSS review, 2026-11-15): no horizontal page scroll anywhere,
  but at 360–600 px the dock (461 px) runs off screen and the search pill, lock and settings sit on
  it; the Ctrl K palette (640), note/doc sheet (600), conflict and Disconnect sheets (560), pw/Add a
  server sheets (420) and popovers (380) are fixed widths centred with a negative margin and clip
  on the left; Vault/Envs panes squeeze the detail to 52–82 px; the doc outline squeezes the text
  to 68–98 px; the Ask composer's Send button is off screen; touch targets under 40 px; no
  `viewport-fit`, safe-area or `dvh` handling; the toast has no max width; the lock gate can't
  scroll.
- Owner answers: phone dock = top, icons only, search becomes an icon, lock/settings stay,
  back/forward hide; Vault and Envs = one pane at a time on phone with a back arrow (two panes
  stay from 600 px); doc outline = an "Outline" pill in the doc header opening a popover (the
  outline column goes away on narrow screens); conflict split = tabs "This computer | Phone" on
  phone (two columns from 600 px). Settings rows are an orchestrator default (control stays right
  while it fits, else drops under the text full width).
- Boards on `docs/web-narrow-boards` (`design/desktop/narrow.html`, real media queries shown
  through iframes) came first; approved 2026-11-16 as drawn (PR #24), with one change: the corner
  icons (search, lock, settings) sit in one glass pill with the same item size as the dock.
- DONE 2026-11-16: PRs #24 (boards) and #25 (build) merged and the web deployed (20261116165421).
  Reminders for the owner: the `qa-narrow` env project made during QA sits in the envs trash;
  Settings → Devices lists an extra "Chrome on Windows" row from the 5201 test sign-in (sign it out);
  restart the 5200 dev server (the session restart closed it) and try the site at a narrow width.
- Built on `feat/web-responsive` (2026-11-16): breakpoints 599 phone / 719 dock icons only / 899
  search pill becomes an icon / 1023 compact, defined once in `packages/tokens` (`breakpoints`) and
  `lib/useMedia.ts`; all new CSS lives in `apps/web/src/styles.narrow*.css` inside max-width queries
  (`narrowCss.test.ts` enforces it and whitelists the four narrow-only elements hidden outside a
  query), so 1024 and wider is unchanged by construction. Vault and Envs show one pane at a time on
  phone (the open item is in the address; a new login is `#/vault/new`; Back, Esc and the browser
  Back return to the list; `replaceHash` in `lib/nav.ts`), doc outline = "Outline" pill + popover,
  conflict split = tabs on phone, sheets/palette/popovers/menus clamped to the viewport,
  `viewport-fit=cover` plus safe-area insets, 40 px hit areas on phone (transparent `::before`),
  16 px inputs on phone. Haiku testers (shell+settings, notes+docs, ask) and my checks at 360 to
  1280 px found no horizontal scroll; an Opus audit found no desktop change except trivial ones
  (fixed); two accepted notes: `viewport-fit=cover` is global (only matters for an installed app on
  a tablet in landscape), and the narrow queries also match print.
- Accepted limits: at 360 px the grid/list toggle sits at the end of the scrolling chip row;
  a four-digit lock timer leaves the dock and corner pills about 3 px apart at 360.
- Not verified: the old build at 1280/1024 side by side (the 5200 dev server was down), Windows
  Hello and the sync dot/lock timer in the top bar (no state reachable), a real phone.
- Out of scope, noted: the Ask follow-up box lets text show through (no blur/opaque fill, all
  widths); an answer rendered raw LaTeX (`$\rightarrow$`); neither is part of this unit.

## Open questions (ask the owner, a/b/c/d)

- None open for unit 4.

- None open. Answered 2026-11-11: a device revoked while closed wipes its copy and queue as soon
  as the server refuses it (offline expiry keeps the copy until then); old QA data deleted (15
  docs, 29 notes); docs slash-command menu gets a board later as its own unit; "Secrets stay
  open for" / "Clear copied secrets after" become per-device rows in the Settings unit.

## Known risks

- Research web results depend on Mojeek answering the server. Mojeek shows a proof-of-work
  CAPTCHA to bursts and to plain scripted requests (SearXNG marks the engine inactive upstream
  for that reason); through SearXNG at ~1.5 s spacing it answered every query on 2026-11-13. If
  it starts answering with the CAPTCHA, Research shows "Couldn't reach SearXNG" and writes from
  notes; Wikipedia alone only adds exact-title articles. Next fallback: a key-based engine.
- Tools: a read-only tool runs without asking, so text the model read (notes, web pages, other
  tool results) can steer it into putting note text in a read-only tool's arguments. Notes are
  unmasked by the owner's choice; notes with credentials should be kept out of AI or moved to the
  vault. DNS rebinding can land one MCP request (with its token) on another address before the
  post-check; no pinning in the edge runtime. Tool results are saved with the chat in plaintext.
- Tools: tool definitions take a quarter of the window at most; on 4k/8k contexts large servers
  are offered without schemas or partly.
- Research not verified live: a write-up reaching the 380 s cap and continuing (unit-tested only),
  a kept research question sent with "Ask now", Save as note/doc of a research turn.
- Fetching result pages reveals the server's address to those sites; DNS rebinding to private
  services on ports 80/443 stays a residual risk (re-check after fetch); restricting the edge
  container's egress (docs/self-hosting.md) matters more now that any search-result host is
  fetched.

- AI unit 2 not verified live: a real model pull (only the input was opened; the pull path,
  continuation and the "Couldn't pull" line are unit-tested), an answer reaching the 380 s cap, the
  "Ask about this" text menu on a real selection, Save as a doc. The edge worker wall limit is
  400 s (`workerTimeoutMs` in the stack's functions `main` router); keep stream caps under it.
- The proxy now lets any container on the Cache stack network call /api/chat and /api/pull, not
  only the edge functions container (restricting by container IP is fragile; revisit if other
  containers join that network).
- Notes are indexed unmasked (owner's choice), so Find and Sources snippets can show
  credential-looking lines from notes.

- AI search cutoff 0.68 was tuned on 8 notes (relevant 0.49–0.65, unrelated ≥ 0.70); a short
  nonsense query can still land near a note that is itself random text ("zxqv" → a note holding a
  random string, 0.657). Revisit as notes grow.
- The repo checks don't type-check `supabase/functions/ai/index.ts` and the files only it imports
  (Deno imports). Before deploying the function, type-check it with a temporary tsconfig mapping
  `npm:@supabase/supabase-js@…` to node_modules and a small `Deno` declaration.
- The first Ctrl K query after the search model was unloaded falls back to words only (cold load
  ≈ 1.6 s vs the 800 ms budget); the palette warms the model on open and embed calls keep it 30 min.

- `link-title`: DNS rebinding between the address check and the fetch can't be pinned in the
  edge runtime; mitigated by a re-check after fetching. Recommend restricting the edge
  container's egress (documented in `docs/self-hosting.md`).
- Not verified in a real browser: the corner countdown (needs a timed secrets policy), Windows
  Hello, Firefox's masked password field, Ctrl+click on a link in a note's title line,
  clipboard-dependent toasts (the test browser blocks the clipboard).
- `apps/web/src/lib/mdTable.ts` has an unused `pipeRanges` helper — remove it.
- `apps/web/src/lib/links.ts` has its own `/^www\./` rule (also strips `www.com`); move it to
  core `stripWww` when that file is next touched.
- `packages/core/test/import.test.ts` is 301 lines (cap 300): split it when next touched.

## Project gotchas

- Vite on Windows serves half-written files: touch + curl every written file, workspace packages
  too (a stale `packages/core` module broke a reload with "does not provide an export").
- The vault secrets window is 5 minutes in the QA pane: Haiku testers are too slow for vault QA;
  the orchestrator runs vault checks itself in one or two javascript calls right after the unlock.
- QA QR images: generate with the `qrcode` npm package in the scratchpad (fake key
  `JBSWY3DPEHPK3PXP`), inject as data URLs, dispatch synthetic paste/drop/change events.
- Check chains must stop on a failed `npm test` (grep alone hides failures): check the exit code.
- Tests that wait for async crypto must wait for the result (`vi.waitFor`), not one macrotask.
- Haiku testers: tool steps are slow — toasts (3–8 s) expire before a click; poll for
  `.toast.show` and click its button in the same javascript call. Ref clicks can land off-screen;
  prefer javascript `.click()`.
- The test browser blocks clipboard writes and downloads; don't count those as app bugs.
- Plain-http title fetches: the edge runtime ignores a custom `Host` header.
- Policies use `public.cache_is_owner()` for RLS; new tables inherit no TRUNCATE etc.
- A config file bind-mounted on its own into a container: `sed -i` replaces the file (new inode),
  so the container keeps the old one; restart the container (a reload is not enough).
- The public API sits behind a proxy that cuts responses at 100 s; the `ai` function stops work at
  ~60 s. Edge workers: 150 s idle limit, 150 MB memory.
- Ollama on the server is shared with other projects: one request at a time, two models loaded.
  Count only bad payloads / 400 / 413 / 422 as a row's fault; timeouts and 5xx mean "Ollama busy".
- Moving web modules into core can create import cycles that only break at runtime in the
  browser ("Cannot access 'x' before initialization" at module load); typecheck, tests and the
  production build all passed while the web dev app crashed (2026-11-17, aiIndexing ↔ writes).
  After any refactor across web/core, load the web app in the browser before committing.
- Phone QA: `adb shell monkey -p … 1` injects one random key event, so the first screenshot after
  it can show Android's grey focus highlight over the capture field (not an app bug; it goes with
  the first touch). In Git Bash set `MSYS_NO_PATHCONV=1` before `adb shell … /sdcard/…`.
- Applying a migration file that was edited after it was applied changes nothing: re-apply the
  changed objects (e.g. `create or replace` the function) and check them with `pg_get_functiondef`.

- Function tests that import `supabase/functions/ai/*` from `packages/core/test` type-check those
  files under core's tsconfig: keep the imported helpers free of relative runtime imports (TS5097).
- Vault-style popovers right-align to their trigger; a trigger on the left needs `align: 'left'`.
- The pane freezes fade-ins until a screenshot: "missing" Sources/pills in a screenshot are usually
  a frozen animation; check computed opacity or take a second screenshot.

## Test data rules

- Create only notes/docs/vault items/env projects named "QA …" / "qa-…" with obviously fake
  values (`fake-…`, `example.test`, RFC TOTP key `JBSWY3DPEHPK3PXP`). Never type a real
  password. Delete QA data permanently when done (check titles before deleting).
- The owner's real notes and docs live in the same instance: testers never touch anything they
  didn't create.

## Reminders for the owner

- None open (owner marked them done 2026-11-15). Done: PRs #17, #18, #19 merged and the web
  deployed (20261115124542); the pasted password changed (owner); the "serwer" note is kept out
  of AI (its card still shows the sudo line); this pane opens without asking (owner's choice for
  this browser, see below). The homeserver MCP HTTP mode is on branch `feat/mcp-http-mode` in the
  homeserver repo, not merged there.

- The browser pane's policies (changed by the owner on 2026-11-12): opens without asking, nothing
  for secrets, Lock after Never, offline limit Never.
- The four stale "Chrome on Windows" device rows are gone (checked 2026-11-11 late); Settings →
  Devices lists this computer and one other Chrome on Windows that opens without asking.
- Password changed by the owner on 2026-11-12 (the old one was pasted in a chat); all other
  sessions ended, so the other browsers sign in again with the new password.

## Remaining work after this unit

- Owner, 2026-11-15: the aim is to move fully from Google Keep, so the mobile app comes next and
  must be fully usable on its own; on the PC the website is enough for now (the Electron desktop
  app waits). In parallel, the web UI gets a responsive pass for narrow windows, split screen and
  phone width. A Chrome extension that works with the server directly is a new task (Brief
  4b87c423).

1. Mobile app (Expo, `apps/mobile`) to replace Google Keep, with the Keep import.
2. Responsive web UI (narrow, split screen, phone width): done and deployed 2026-11-16 (PRs #24, #25).
3. AI unit 6 (Tidy / hints).
4. Self-hosting release.
5. Desktop (Electron), browser extension (desktop-based 2eacec42 or server-based 4b87c423).
6. Pasted images and videos (storage bucket), agent access (needs boards), CLI.
