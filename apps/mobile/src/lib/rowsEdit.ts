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
