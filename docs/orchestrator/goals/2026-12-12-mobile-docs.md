# Goal

_Set 2026-12-12 · status: achieved 2026-12-17 (PR #41 merged)_

**Goal.** Docs on the phone (M6, Brief 431c0a03): docs sit in the notes grid like on the web (board 26); I open one and read it (27), edit it with live markdown where only the caret line shows its syntax (28), jump with the outline sheet (29), use the ⋯ sheet (30), settle a conflict (31); tables are fully functional (read and edit); I start a doc from the capture bar (typed text becomes the title, desktop's doc icon); docs open from search and from [[wiki links]]; everything follows the current workspace, works offline and syncs like notes.

**In scope.**
- D1 shared logic: the web's pure doc helpers (line kinds, inline marks, Enter/Backspace/list Tab, tables, meta line) move to `packages/core`; web unchanged.
- D2 phone data: grid, Trash and search read `docs`; save through the sync engine with drafts; conflict view handles docs; doc tags follow `#tags` like the web.
- D3 phone UI (plan approved by the owner first): doc card badge, capture doc icon, doc screen (reading, caret-line editing, tables), outline sheet, ⋯ sheet, conflict, docs in Trash and search.
- New APK on the owner's phone.

**Not in this goal.** Doc pin, tint, archive and Add tag (docs have no such columns; the ⋯ sheet matches the web: Copy text, Keep out of AI, Move to workspace…, Delete), Ask about this (M8), Focus, formatting buttons (board 28: not decided), Export.

## Done when

### Works
- [ ] Every board flow (26–31), tables, capture, search, wiki links, Trash on the owner's phone, offline then back online · proof: tester run
- [ ] typecheck, lint, test, build green · proof: orchestrator run

### Looks
- [ ] Matches boards 26–31 in both themes · proof: phone screenshots next to the boards

### Feels
- [ ] Caret-line editing never jumps or loses text; back flushes the save; outline tap scrolls and closes · proof: tester run

### Holds up
- [ ] Tests for doc save, drafts, conflict, workspace scope and the shared helpers; final Opus audit with no blocker or major · proof: tests + audit

### Shipped
- [ ] PR open (owner merges), APK on the owner's phone, Brief 431c0a03, TASKS, STATE updated · proof: PR link

## Owner decisions (2026-12-12)
- ⋯ sheet matches the web's doc menu (no migration). Tables fully functional on the phone. Capture text becomes the doc title, desktop's doc icon. Docs in phone search, following the workspace scope. Boards 26–31 approved to build.

## Proof
- Checks pass: typecheck, lint, test, build.
- Emulator QA runs 2–5 covered the grid, capture, doc screen, outline, ⋯ sheet, tables, wiki links, search, Trash, Back-save, themes, accessibility and the privacy cover.
- Final audit: no blocker.
- Known limits: two quick on-screen Enters under ~0.4 s can give one new line; hardware Backspace on an empty line does nothing; after a hardware Enter mid-line the caret can land at the end of the new line; a pasted literal marker within 1 s of a marker being taken reads as typing; a table cell with a typed backslash before a pipe shows a plain pipe; draft recovery edge cases need the memory store fallback or a kill inside a multi-step window; a text-only doc of a lone `#` counts as blank.
