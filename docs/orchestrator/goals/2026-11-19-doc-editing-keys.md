# Goal

_Set 2026-11-19 · status: achieved 2026-11-19 (PRs #33 and #32 merged 2026-11-19; web deployed 20261119185510)_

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
- [x] Every shortcut and Tab case unit-tested and walked in the `seed` tab · proof: tests + tester run ✓ 2026-11-19: docFormat, mdInline, docTable and core tabText tests; final walk items 1–8 and 12 pass (wrap, toggle, bold+italic, merge, split, code refusal, heading clamp, Tab with and without a selection, list nesting, note rows); Ctrl E round trip checked by the orchestrator after the last fix
- [x] Doc hr gap measured equal above and below · proof: tester measurement ✓ 2026-11-19: 35.1 px above, 35.0 px below (p, blank, ---, p); 43.1 / 43.0 with a blank on both sides
- [x] Phone selection colour on a built APK · proof: adb screenshot ✓ 2026-11-19: release APK on the owner's phone, Search field selection shows the soft lineHi highlight and text-coloured handles (dark theme; phone light theme not checked)
- [x] typecheck, lint, test, build green; no console errors · proof: orchestrator runs ✓ 2026-11-19: all four green after the last fix; no console errors during the final walk (earlier hook-order errors came from hot reload swapping hooks)

### Looks
- [x] Both themes and narrow width; selection readable on every note tint · proof: tester screenshots ✓ 2026-11-19: dark and light screenshots, 390 px with no horizontal overflow; contrast under the selection on all five tints ≥ 9:1 for text and ≥ 4.9:1 for soft text in both themes (computed from the tokens)

### Feels
- [x] One undo step per shortcut and per Tab; Escape leaves the editor; ⌘ shown on a Mac · proof: tests + tester run ✓ 2026-11-19: one Ctrl Z per shortcut and Tab (walk); Escape leaves the editor, in focus mode it leaves focus mode first, in a table it moves below the table; no shortcut label is drawn in this unit, a Mac takes ⌘ only (unit test, no Mac run)

### Holds up
- [x] IME composition, multi-line selection, existing markers, code and table rows · proof: tests + audit ✓ 2026-11-19: composing guard kept, selections beyond the active row ignored, existing markers merge/split/unwrap, code lines and inline code refused, table edits stay inside the cell (tests + four audits; 400k-case fuzz: no throws, no lost characters)
- [x] Final Opus audit: no blocker or major findings · proof: audit report ✓ 2026-11-19: round 3 "no blocker or major"; the owner-approved round 4 introduced one major (split widening), fixed and confirmed by the fuzz (0 wrong-style splits) and tests; minors left are in docs/TASKS.md

### Shipped
- [x] Unit 1 PR open; Unit 2 boards PR open and shown to the owner; Brief and TASKS updated;
  STATE and handoff written; no TODO/stub in scope · proof: PR links ✓ 2026-11-19: PR #33 (https://github.com/MichalDakowicz/cache/pull/33), boards PR #32 (https://github.com/MichalDakowicz/cache/pull/32) with its open questions sent to the owner; Brief 301383c1 and 12868a33 done, 4eb94ba9, 431c0a03, 96284d55 noted and waiting on the boards; TASKS and STATE updated; no TODO in the diff

## Changes
- 2026-11-19 (after achieving): owner added "right-click keeps the selection"; built on the same branch, two audits, browser-checked (commit on PR #33).
- 2026-11-19: after three audit rounds the owner chose one more round for minors 1–4; backtick escaping for Ctrl E tracked in TASKS.
- 2026-11-19: Tab override added by the owner before approval.
