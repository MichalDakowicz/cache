# Goal

_Set 2026-12-21 · status: active_

**Goal.** On the phone I can put pictures into a doc the way I already do in a note, and I can
share text, links and pictures from any other app straight into Cache as a new note (M5), so the
phone can replace Google Keep for daily capture.

**In scope.**
- A · Phone docs images (Brief aea8536e): "Add image" is the first row of the open doc's ⋯ sheet
  (owner, 2026-12-21; board 30 updated to show it), opening the Gallery / Camera sheet (board 41);
  the picture lands on the caret line (or at the end of the text when no line is being edited)
  and grows into place from the local copy as in notes; a keyboard image paste into a doc line
  lands the same way; a pick still lands in the right doc when Android kills the app while the
  picker is up; offline it waits like a note's picture ("Waiting for connection").
- B0 · One new phone board "Share · image in" (owner, 2026-12-21): what the share card shows when
  pictures (one or several, alone or with text) are shared in. Approved as drafted (owner, 2026-12-21): pictures show like a note card's header (max 2,
  "+N") above the text, placeholder "Write it down…"; on Save they become the note's header images.
- B1 · M5 share sheet (Brief 2e837412, boards 19–20 + the new board): Android share target
  "Cache" as a small card over the sending app; shared text prefilled and editable, first line
  becomes the title; a URL gets the link row (title fetched later); shared pictures go into the
  note as on the new board; Save leaves the card, toast "Note saved", you stay in the other app;
  works offline (local copy + edit queue); follows the device's opening policy (locked → asks as
  the app does). A shared note always lands in Main, top level (owner, 2026-12-21).

**Not in this goal.** Videos (parked until the owner decides how they work), sharing files other
than pictures, a widget (M9), sharing out of Cache.

## Done when

### Works
- [ ] A: Add image from Gallery and Camera into a doc, keyboard paste into a doc line, app killed
  during the pick, offline then online; the picture is on the web after sync · proof: emulator run
- [ ] B: share text, a link, one picture, several pictures, text + picture from another app;
  offline then online; locked app asks first · proof: emulator run
- [ ] typecheck, lint, test, build green · proof: orchestrator run

### Looks
- [ ] Matches boards 30, 41, 46, 19, 20 and the new share board, both themes · proof: emulator
  screenshots next to the boards

### Feels
- [ ] The picture grows in (220 ms, no spinner); the share card opens fast and Save returns you to
  the other app at once; Android Back closes the card without saving · proof: tester run

### Holds up
- [ ] Nothing shared or picked is lost when the app is killed, offline, or the doc is in conflict;
  shared content is never logged · proof: tests + audit
- [ ] Final Opus audit per unit: no blocker or major · proof: audit report

### Shipped
- [ ] One PR per unit (A, B), opened; owner merges; APK on the owner's yes; Brief, TASKS, STATE
  updated · proof: PR links
