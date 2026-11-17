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
  return bodyBlocks.typedMarker(next, id, caret) ?? { rows: next };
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
