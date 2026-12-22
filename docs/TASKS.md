# Cache — build task list

The order to build Cache in. Every line is a task in **Brief project `p-0e64a15c` ("cache")**;
the code in brackets is the start of its Brief ID.

> **Use Brief while completing these.** Brief is the source of truth; this file only sets the order.
>
> 1. `brief_orient` with the repo path (`C:\stuff\cache`) to see what's open, claimed or blocked.
> 2. `brief_claim_entry` before you start a task. Leave tasks claimed by someone else alone.
> 3. `brief_append_line` for findings and decisions as you go: lowercase, one line, no full stop.
> 4. Stuck on something only the user can answer? `brief_ask` on that task and move on to another one.
> 5. `brief_finish_entry` with `done` only after you have verified the result (and checked it in the
>    app where it shows). Then tick the box here.
> 6. Several tasks sent together = one unit on one branch (see CLAUDE.md → Git workflow).
>
> Before starting, check that the task matches `design/desktop` and `docs/ideas.html`. If the
> design doesn't show something, ask instead of guessing.

## Order (owner, 2026-11-15)

The mobile track below comes **before** the unchecked items in sections 1–7. On the PC the web
app is enough for now; the Electron desktop app waits. Goal: an Android app good enough to leave
Google Keep. Units in order, each its own `feat/mobile-<thing>` branch and PR from main:

- [x] M0 · Phone boards in `design/mobile/` (docs/mobile-boards), approved by the owner `[2e837412]`
- [x] M1 · App shell + sign-in: Expo app, React Native adapters (SQLite local copy, Keystore via
  expo-secure-store, crypto), server address + password (or scan Settings → Show QR), per-device
  policy with fingerprint, the password every few days, remote sign-out `[2e837412]`
- [x] M2 · Notes like Keep: 2-column grid, pinned first, capture, checklists, bullets, `---`,
  tints from ⋯, tag chips, archive, 30-day trash with undo, search
- [x] M3 · Offline on the phone: local copy, edit queue, conflicts, live updates, offline open,
  wipe on sign-out / removed device
- [x] M4 · Google Keep Takeout import on the web (Settings → Data → Import; importer in
  packages/core so the phone can reuse it) `[9e343a05]` (import half)
- [x] M5 · Share sheet: text, links and pictures shared from other apps become a note `[2e837412]`
- First APK to install for daily use: after M5.
- [x] M6 · Docs (read and edit) `[431c0a03]` (phone boards 27–32 in PR #32, waiting for the owner)
- [ ] M7 · Vault and Envs (view, copy and edit under the device policy; phone boards 58–79 approved)
- [ ] M8 · Ask / Find / Research through the server (offline keeps the question)
- [ ] M9 · Home-screen quick note / checklist widget `[2e837412]`
- [ ] M10 · Reminders as notifications (ask the owner before building)

## 0 · Lock the UI

- [x] Review the desktop prototype (all boards, both themes) and lock it before any functionality `[4e307236]`

## 1 · Foundation: server, auth, encryption, sync

- [x] One owner per instance: sign-ups off, setup creates the owner with a hidden internal identity `[982dc58b]`
- [x] Sign in with server address + password; web is just its URL + password `[c88cde0c]`
- [x] Vault + envs encrypted on the device (Argon2id), server stores only ciphertext `[7d31a1dd]`
- [x] Wrapped data key: password change re-wraps one key `[cd47cd6d]`
- [x] Per-device unlock policy for opening Cache and for showing secrets `[c1a139cf]`
- [x] Ask for the password every few days even on biometrics / trusted devices `[db8ea9bb]`
- [x] Devices list with policy and last seen; sign any device out remotely `[05d16291]`
- [ ] No telemetry; update check opt-in, GitHub releases only `[644691b2]`
- [x] Offline-first local copy, edits queue and sync, one quiet status dot `[e715a709]`
- [x] Sync conflict sheet: line diff, keep one or both `[ec161f11]`
- [x] Live updates: changes from another device show up without a reload `[6ed50fae]`
  - Notes and docs already refetch on realtime; extend to open docs (merge remote edits instead of loading once), tags, devices list, remote sign-out, vault and envs.
  - An open note edited elsewhere shows a small "updated on another device" hint, never overwrites what is being typed.
  - Web app notices a newer deployed version and offers a quiet refresh, never while writing.
  - Builds on the offline queue and the conflict sheet; do it with them.

## 2 · Desktop shell

- [ ] Window controls pop out of the top-right corner on a shove `[4396ffd0]`
- [x] Custom overlay scroll + fade under the dock `[8ddf312b]`
- [ ] Custom right-click menu per target `[a3749f39]`
- [x] Keyboard first: N, D, Ctrl K, F, L, Escape `[6b33bcee]`
- [ ] Ctrl K palette across notes, docs, vault, envs, actions; Tab asks AI `[4ece1924]`
- [ ] Global quick-capture hotkey + tray icon `[0cda7cc3]`
- [x] QR with the server address to add the phone `[33b3a5ce]`

## 3 · Notes

- [x] Capture bar as the focal point, N opens, Escape saves `[584789ea]`
- [x] Masonry grid + list view, pinned first, checklists, #tags as filter chips `[7995de00]`
- [x] Note opens as a sheet from its card and shrinks back `[361b686c]`
- [x] Tints only from the note's ⋯ menu `[dd30590b]`
- [x] Archive + 30-day trash, undo toasts instead of confirms `[8b02ad7f]`
- [ ] Auto title, link notes from a pasted URL, reminders in plain words `[dc9c460c]`
- [ ] [[Wikilinks]] + backlinks, pasted images and videos, promote note → doc `[aea8536e]`
- [ ] Pictures in notes and docs, web + phone notes: paste, drop, pick, camera, header / in-text /
  attachment, viewer, offline, Keep import, phone docs `[aea8536e]` (open: videos, parked)
- [ ] "Focus for this week" note first; reopen where you left off `[2ef300c5]`

## 4 · Docs

- [ ] Live markdown, outline, code blocks, slash commands, export `[c9bac1cf]`
- [x] Focus mode on F `[ea5b57c3]`
- [x] Formatting shortcuts (Ctrl/⌘ B, I, E, Shift X), Tab indents, Escape leaves the editor `[301383c1]`
- [x] Rule (`---`) sits centred, same gap above and below `[12868a33]`
- [x] Cache's neutral text selection on web and phone `[4eb94ba9]` (format bar and phone menu: boards in PR #32)
- [ ] Format bar on a doc selection; Cache's own phone selection menu (boards in PR #32, waiting for the owner) `[4eb94ba9]`
- [ ] Doc shortcut follow-ups (minor, from the 2026-11-19 audits): Ctrl E over text holding a backtick
  (needs a longer fence); a split where the touched nested mark spans the whole token drops it
  (`***a b c***` + Ctrl I on `b`); wrapping right next to a same-kind mark adds a pair instead of
  merging (`**ab**`, select `b`, twice); a whitespace-only selection inserts an empty pair inside a
  mark; a note row `	- x` reads as a nested bullet after reload; partial-marker selections
- [ ] A doc closed while its tab is in the background stays invisible until the tab is shown
  (close motion waits on animation frames; pre-existing)
- [x] Right-click on selected text keeps the selection (docs, note body, capture, tables); the
  mouse-opened menu leaves focus in the text and takes arrows, Enter and Escape (owner, 2026-11-19)
- [ ] Text menu follow-ups (pre-existing): menu Paste skips the doc's paste handling (TSV → table,
  newline into a table cell); "Turn into checklist" and "Link to a note…" do nothing in docs and
  "Turn into checklist" reaches both the sheet and the capture when both are open; "Link to a
  note…" from a keyboard-opened menu does nothing; a mouse-opened menu isn't announced to screen
  readers (keyboard openers get the focusing menu)

## 5 · Search

- [x] Hybrid search: Postgres full-text + pgvector from Ollama `[d031028c]`
- [ ] Smart filters from plain words, saved views `[e17fea63]`

## 6 · Vault and envs

- [x] Secrets open timer in the corner; copied secrets clear with a draining toast `[69b0799e]`
- [x] Password generator popover `[c0e770c0]`
- [x] Vault extras: TOTP, reuse/weak warning, imports `[3fcef35a]`
- [x] Envs: projects → files → keys, paste/drop import, copy as file `[acf7a869]`
- [x] Envs diff + check against .env.example `[df29671b]`
- [ ] CLI: `cache env pull <project> <file>` `[3b53ef31]`
- [ ] Agent access: opt-in per login so AI agents in a browser can use chosen logins without seeing the plaintext, expiring grants, audit line `[b2f142b4]`

## 7 · AI (Ollama)

- [x] AI never sees vault or env values `[ab7b0225]`
- [x] Three modes: Ask, Research, Find `[2570c48d]`
- [x] Ask: answers with numbered citations, save as note `[57499930]`
- [x] Research: visible steps, notes + web (SearXNG) + tools, cited write-up `[df63ff8c]` (tool steps come with MCP, unit 4)
- [x] Model chip: model, context, reasoning, web access, make default `[d309c98f]`
- [x] Ollama status in Settings; pull models from the chip `[55600dec]`
- [x] MCP servers in Settings, per-chat toggles, writes always ask `[e2c11a64]`
- [x] Offline AI fallback (local full-text, queue questions, own Ollama if set) `[82265f53]`
- [ ] Tidy a note with AI, shown as a diff to accept `[e5ac908b]`
- [ ] Merge hint + tag suggestions, never applied silently `[44fbef70]`
- [x] "Ask about this doc" `[11b5d0c4]`

## 8 · Web and mobile

Web follows the desktop design (no separate tasks until a web board says otherwise).

- [ ] Mobile: biometrics, share-sheet capture, quick note / checklist widget `[2e837412]`

## 9 · Browser extension

- [ ] Extension fills passwords via the desktop app, stores nothing `[2eacec42]`
- [ ] Chrome extension that works with the server directly (no desktop app): its own device, capture a selection/link/page, search notes, fill logins; needs new boards and a security design `[4b87c423]`

## 10 · Self-hosting and release

- [ ] One compose file + setup script that prints the server address `[663571bd]`
- [ ] Self-hosting docs from zero to running `[fe2046d0]`
- [ ] Google Keep import + nightly encrypted export `[9e343a05]`

## 11 · Agents, workspaces and sharing

Ideas, not specs: each needs boards in `design/desktop` and the owner's go before building.

- [ ] MCP server for agents: chosen notes/workspaces readable, creatable and manageable by AI agents; outside chats can send information straight into Cache; opt-in, never vault/env values, writes undoable, revocable `[298ce2a7]`
- [x] Note workspaces: a main one by default, more per project or for AIs; each its own surface; notes move between workspaces `[96284d55]` (PR #38, merged and deployed 2026-12-12; AI/MCP workspaces belong to 298ce2a7)
- [ ] Sharing: work together through a custom invite link; view-only link without signing in — for one note or a whole workspace. Owner (2026-11-11): sharing by link is allowed, still no account creation; working together needs thinking through first. Needs boards and a security design `[77782aed]`

## Later

- [ ] "Away from home" rule for trusted devices `[0102a45f]`
- [ ] Version history per note, templates `[91f6fbcd]`
- [ ] Opt-in breach check, history per env key `[5107d197]`
- [ ] Weekly look-back, voice notes via Whisper `[06ee1f82]`
- [ ] Daily note, writing goal in focus mode, resurface related notes `[fa9ddb70]`
- [ ] Extension without the desktop app; fill env values into dashboards `[da1b06a7]`
