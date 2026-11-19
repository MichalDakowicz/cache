# Goal

_Set 2026-11-19 · status: active_

**Goal.** Writing in docs feels like an editor: Ctrl B / I / E / Shift X format the selection,
Tab indents instead of leaving the editor, the gap below a `---` rule matches the gap above, and
selected text uses Cache's own neutral highlight on web and phone. The undrawn pieces of this
batch get boards for the owner's approval.

**In scope.**
- Unit 1 `feat/docs-editing-keys` (Brief 301383c1, 12868a33, 4eb94ba9 colour + handles half, plus
  Tab, owner 2026-11-19): doc shortcuts (⌘ on a Mac) Ctrl B `**`, Ctrl I `*`, Ctrl E `` ` ``,
  Ctrl Shift X `~~`, wrapping the selection or removing markers already there, markers around the
  caret with no selection, Ctrl K stays search; Tab inserts a tab character on plain doc lines and
  note-body lines, Shift Tab removes one, lists / tables / code keep today's Tab, Escape still
  leaves (no keyboard trap); doc hr gap; selection colour from the existing `lineHi` token on web
  (`::selection`) and phone (highlight, caret, handles). No new colour.
- Unit 2 `docs/boards-editing-workspaces`: boards only: format bar on select (desktop + narrow),
  Cache's own text-selection menu on the phone, Docs on the phone (M6), note workspaces (desktop +
  phone: switcher, new workspace, move a note).

**Not in this goal.** Building the format bar, phone selection menu, phone Docs or workspaces
(they wait for the owner's OK on the boards), M5 share sheet, the other open Briefs.

## Done when

### Works
- [ ] Every shortcut and Tab case unit-tested and walked in the `seed` tab · proof: tests + tester run
- [ ] Doc hr gap measured equal above and below · proof: tester measurement
- [ ] Phone selection colour on a built APK · proof: adb screenshot
- [ ] typecheck, lint, test, build green; no console errors · proof: orchestrator runs

### Looks
- [ ] Both themes and narrow width; selection readable on every note tint · proof: tester screenshots

### Feels
- [ ] One undo step per shortcut and per Tab; Escape leaves the editor; ⌘ shown on a Mac · proof: tests + tester run

### Holds up
- [ ] IME composition, multi-line selection, existing markers, code and table rows · proof: tests + audit
- [ ] Final Opus audit: no blocker or major findings · proof: audit report

### Shipped
- [ ] Unit 1 PR open; Unit 2 boards PR open and shown to the owner; Brief and TASKS updated;
  STATE and handoff written; no TODO/stub in scope · proof: PR links

## Changes
- 2026-11-19: Tab override added by the owner before approval.
