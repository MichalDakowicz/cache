import { bodyBlocks } from '@cache/core';

type Row = bodyBlocks.Row;
type Edit = bodyBlocks.Edit;
type NewId = bodyBlocks.NewId;

/**
 * A row's text changed on the keyboard. Text with a line break in it was pasted: its lines become
 * rows. Otherwise `- `, `1. ` or `[] ` typed at the start turns the row into that kind of item.
 */
export function typed(rows: Row[], id: number, text: string, caret: number, newId: NewId): Edit {
  const row = rows.find((r) => r.id === id);
  if (!row) return { rows };
  if (/[\r\n]/.test(text)) {
    return bodyBlocks.pasteRows(rows, id, 0, row.text.length, text, newId);
  }
  const next = bodyBlocks.setText(rows, id, text);
  return bodyBlocks.typedMarker(next, id, caret, row.text === '') ?? { rows: next };
}

/**
 * A chunked or fast keyboard puts more characters in the native input before the redraw that
 * removed a typed mark from it arrives, so the next events still carry the mark. `raw` is the last
 * native text, `cut` how much of its start the row no longer shows, `text` the row's text after it.
 */
export interface RowStale {
  id: number;
  cut: number;
  raw: string;
  text: string;
}

/** `typed`, reading a text that carries on from a stale native one as what it adds to the row. */
export function typedChunk(
  rows: Row[],
  id: number,
  text: string,
  caret: number,
  newId: NewId,
  stale: RowStale | null,
): { edit: Edit; stale: RowStale | null } {
  const row = rows.find((r) => r.id === id);
  const carry =
    row !== undefined &&
    stale?.id === id &&
    stale.text === row.text &&
    text.length > stale.raw.length &&
    text.startsWith(stale.raw);
  const cut = carry ? stale.cut : 0;
  const shown = text.slice(cut);
  const edit = typed(rows, id, shown, carry ? shown.length : caret, newId);
  const after = edit.rows.find((r) => r.id === id)?.text;
  if (after === undefined || /[\r\n]/.test(text)) return { edit, stale: null };
  const eaten = shown.length - after.length;
  if (!carry && eaten <= 0) return { edit, stale: null };
  return { edit, stale: { id, cut: cut + Math.max(eaten, 0), raw: text, text: after } };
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
  selection: { start: number; end: number } | undefined,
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
