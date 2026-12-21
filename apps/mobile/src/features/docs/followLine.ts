/** The caret's line when the ⋯ menu was tapped: its row, and its id, which survives lines shifting. */
export interface Mark {
  row: number;
  line: number | undefined;
}

/**
 * The text row a picture goes after, null for the end of the text. While the editor that took the
 * mark lives, its line is found by id. Once it is gone, another editor of the same doc has other ids,
 * so the picture goes to the end; with nobody holding the doc open, the old row still fits the saved text.
 */
export function followRow(
  mark: Mark,
  ids: readonly number[],
  editorGone: boolean,
  openElsewhere: boolean,
): number | null {
  if (editorGone) return openElsewhere ? null : mark.row;
  const at = mark.line === undefined ? -1 : ids.indexOf(mark.line);
  return at < 0 ? null : at;
}
