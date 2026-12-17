import { bodyBlocks } from '@cache/core';
import { editSpan, onRaw, type Behind } from './nativeText';

type Row = bodyBlocks.Row;
type Edit = bodyBlocks.Edit;
type NewId = bodyBlocks.NewId;
type Selection = { start: number; end: number };

/**
 * A row's text changed on the keyboard, edited from `base`: the row as its input held it (the row
 * itself unless the input is behind). Text with a line break in it was pasted: its lines become
 * rows. Otherwise a mark typed at the start (`- `, `1. `, `[] `) turns the row into that item.
 */
export function typed(
  rows: Row[],
  id: number,
  text: string,
  newId: NewId,
  base?: Row,
  sel?: Selection,
): Edit {
  const row = rows.find((r) => r.id === id);
  if (!row) return { rows };
  const from = base ?? row;
  const start = base ? rows.map((r) => (r.id === id ? base : r)) : rows;
  const next = bodyBlocks.setText(start, id, text);
  if (/[\r\n]/.test(text)) {
    if (base) {
      // the raw text still holds a mark typed before the paste: its first line is that item
      const m = bodyBlocks.typedMarker(next, id, text.length, 0);
      const t = m?.rows.find((r) => r.id === id)?.text;
      if (m && t !== undefined) return bodyBlocks.pasteRows(m.rows, id, 0, t.length, t, newId);
    }
    return bodyBlocks.pasteRows(start, id, 0, from.text.length, text, newId);
  }
  // a mark in the raw text was taken already, so all of it counts as typed; otherwise the
  // selection says where the key landed (the common prefix would misplace a space after a `-`)
  const span = editSpan(from.text, text);
  const at = base ? undefined : sel;
  const caret = at ? caretAfter(from.text, text, at) : span.to;
  const typedFrom = base ? 0 : (at?.start ?? span.from);
  return bodyBlocks.typedMarker(next, id, caret, typedFrom) ?? { rows: next };
}

/** The row's input may still hold `raw`, typed over a row of `kind`, where it should show `drawn`. */
export interface RowBehind extends Behind {
  kind: Row;
  drawn: string;
}

/**
 * `typed` for a row's native input text: edited from the raw text the input may still hold, or
 * from the row (see `onRaw`), so one event of any shape makes the row typing it slowly would.
 * Gives what the input may hold next.
 */
export function typedNative(
  rows: Row[],
  id: number,
  text: string,
  newId: NewId,
  behind: RowBehind | null,
  now: number,
  sel?: Selection,
): { edit: Edit; behind: RowBehind | null } {
  const row = rows.find((r) => r.id === id);
  if (!row) return { edit: { rows }, behind: null };
  const live = behind?.kind.id === id && behind.drawn === row.text ? behind : null;
  const base =
    live && onRaw(row.text, text, live, now) ? { ...live.kind, text: live.raw } : undefined;
  const edit = typed(rows, id, text, newId, base, sel);
  const drawn = edit.rows.find((r) => r.id === id)?.text;
  if (drawn === undefined || drawn === text || /[\r\n]/.test(text)) return { edit, behind: null };
  return { edit, behind: { kind: base ?? row, raw: text, drawn, at: now } };
}

/** The markdown a body is stored as, after its rows were read and written back. */
export const roundTrip = (body: string): string => {
  let n = 0;
  return bodyBlocks.serializeRows(bodyBlocks.parseRows(body, () => ++n));
};

/** Ticks or unticks one checklist row and gives the stored text. */
export const tickRow = (rows: Row[], id: number): Row[] => bodyBlocks.toggleRow(rows, id);

/**
 * Where the caret is after a row's text changed on the keyboard, from the selection the input
 * reported before the change (the change event comes first) and how much text came or went. With
 * no selection known the caret is taken to be at the end.
 */
export function caretAfter(
  before: string,
  after: string,
  selection: Selection | undefined,
): number {
  if (!selection) return after.length;
  const inserted = after.length - (before.length - (selection.end - selection.start));
  return Math.min(Math.max(selection.start + inserted, 0), after.length);
}

/**
 * Row ids for a text that replaces what is written: each row keeps the id of the row at its
 * position, so the inputs stay mounted (and focused, caret where it was) and only new rows get
 * new ids.
 */
export function reuseIds(old: readonly Row[], fresh: NewId): NewId {
  let i = 0;
  return () => old[i++]?.id ?? fresh();
}

/** Whether what the editor shows already is the incoming text, as the editor would write it. */
export const sameBody = (
  shown: string,
  incoming: string,
  canonical: (body: string) => string,
): boolean => shown === incoming || shown === canonical(incoming);
