# Goal

_Set 2026-11-18 · status: achieved 2026-11-19 (PR #30 open, merge and deploy waiting for the owner)_

**Goal.** M4 "Google Keep Takeout import on the web": I can drop my Google Keep Takeout .zip into
the web's Settings → Data → Import, see the drawn preview, import, and find every note in Cache on
the web and on the phone, so I can leave Keep.

**In scope.** The importer in `packages/core` (pure, tested, reusable by the phone later; the
phone's "Import is on the web for now" row stays), the web's Import row and preview sheet,
writing the notes through the normal sync path. Labels → tags, checklists, pinned, archived,
colours → nearest of the five tints, created/edited dates kept; images, drawings and voice
recordings left out and counted.
**Not in this goal.** Import on the phone, Markdown folders from the same row, the nightly
encrypted export half of Brief 9e343a05.

## Done when

### Works
- [x] A Takeout-format fixture zip and the owner's real export import with nothing lost or
  garbled: Polish characters, long notes, empty titles, checklists with ticked items, labels →
  tags, pinned, archived, tints, dates · proof: core tests + tester run ✓ 2026-11-19: core keep tests (readZip, readZipShapes, keepEdges, colors); tester imported the 10-note fixture (checklist with Bread ticked, #shoppinglist, pinned, sage, Polish, 400-line, untitled, archived → Archive, trashed and image counted) and the owner's export (3 of 4, 1 in Keep's trash); server rows keep 2021-03-04 / 2022-05-06
- [x] Re-importing the same zip adds 0 notes · proof: test + second browser import ✓ 2026-11-19: keepCheck + keepEdges tests; second browser import of fixture and owner export showed "Import 0 notes", Import disabled
- [x] Imported notes show on the phone · proof: one adb check on the built APK ✓ 2026-11-19: installed release APK on the owner's phone showed QA Groceries pinned with its checklist and the imported tags (adb screenshot, deleted after: it showed private notes)
- [x] All checks green, no console errors · proof: orchestrator runs ✓ 2026-11-19: typecheck, lint, test, build green (orchestrator); no console errors during import (logged in the tab)

### Looks
- [x] Sheet matches board `#importSheet`: "Import N notes", rows "Title · first line",
  duplicates dimmed "· already here", "N had images, not imported", "N were in Keep's trash, not
  imported", Cancel / Import · proof: screenshots next to the board, both themes, narrow width ✓ 2026-11-19: tester screenshots in dark, light and 390 px; copy matches #importSheet line by line (title, rows, dimmed "· already here", both under-list lines, Cancel / Import)

### Feels
- [x] A 5,000-note / 1 GB zip doesn't freeze the tab (parsing off the main thread) · proof: timed
  tester run ✓ 2026-11-19: 5,000 notes + 1 GB attachment: sheet in under 7 s, longest main-thread gap 99 ms (heartbeat); parsing in keepWorker
- [x] Keyboard: focus into the sheet, Tab trapped, Escape cancels · proof: tester run ✓ 2026-11-19: tester: focus inside, Tab cycles Cancel/Import, Escape closes and returns focus to Import

### Holds up
- [x] Zip bombs, huge entries and path-traversal names are refused without hanging; HTML in note
  text is never rendered; script in labels becomes clean tags; nothing but notes and tags reaches
  the server · proof: tests + audit + network log ✓ 2026-11-19: readZipCrafted/readZipShapes tests (shared offsets, compressed budget, 4 KB local extra, ZIP64, traversal names); three audits; network log: only notes, tags, note_tags (one batched insert)
- [x] Final Opus audit: no blocker or major findings · proof: audit report ✓ 2026-11-19: final audit "no blocker or major"; its two minors fixed in round 3

### Shipped
- [x] Pushed, PR open; TASKS M4 ticked; Brief import half finished; STATE updated; no
  TODO/stub in scope · proof: PR link, diff ✓ 2026-11-19: PR #30 (https://github.com/MichalDakowicz/cache/pull/30), TASKS M4 ticked, Brief 9e343a05 import-half line, STATE updated, no TODO in the diff

## Decisions (owner, 2026-11-18)

1. "Already here" = same title and body (whitespace trimmed) against all notes, archived and
   trashed included. Duplicates inside the zip itself import once.
2. Keep's trashed notes are left out and counted: "N were in Keep's trash, not imported".
3. Dates: created and edited dates kept, no migration; core's push keeps `updated_at` on creates;
   imported notes sort by their Keep edited date.
4. Toast: "Imported 212 notes · 3 already here" (second part dropped at 0; "1 note").
5. Zip library: fflate 0.8.x (MIT), streamed, only Keep `.json` entries inflated.
6. Limits: any zip size; each note JSON ≤ 1 MB unpacked; whole import ≤ 50 MB / 20,000 notes;
   over that → "Couldn't read this file."
7. Offline: allowed, through the local copy and edit queue; duplicates checked against the
   local copy.
- Defaults: a zip with no Keep notes → "Couldn't read this file."; labels go through the same tag
  cleaning as "Add tag…".

## Changes
- 2026-11-18: goal set (approved by the owner)
- 2026-11-19: owner chose the loose duplicate match and approved "Couldn't import these notes."; goal review clean, all 10 bars met
