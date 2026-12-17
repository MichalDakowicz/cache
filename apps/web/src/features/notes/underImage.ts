import { bodyBlocks, isImageRow, isList } from '@cache/core';

/**
 * Backspace at the start of a row right under an image never merges into the image's line:
 * the image takes the focus, and an empty row there goes. Null when the row is not under one.
 */
export function underImage(
  rows: bodyBlocks.Row[],
  id: number,
): { focus: number } | { edit: bodyBlocks.Edit } | null {
  const i = rows.findIndex((r) => r.id === id);
  const row = rows[i];
  const above = rows[i - 1];
  if (!row || isList(row) || !above || !isImageRow(above)) return null;
  if (row.text) return { focus: above.id };
  return { edit: { rows: rows.filter((r) => r !== row), focus: { id: above.id, offset: 0 } } };
}
