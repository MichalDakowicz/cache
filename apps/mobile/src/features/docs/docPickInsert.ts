import { insertImageLines, joinImages, splitImages } from '@cache/core';

/**
 * A doc's text with the picture `lines` on lines of their own after the text line `row` (the caret's;
 * a table or code block it is in is passed whole), or at the end of the text when no line was being
 * edited. Header and attachment lines stay apart.
 */
export function insertPicked(body: string, lines: string[], row: number | null): string {
  const frame = splitImages(body);
  const text = frame.text.split('\n');
  const here = row !== null && row >= 0 && row < text.length;
  const at = here ? { row, col: text[row]!.length } : null;
  return joinImages({ ...frame, text: insertImageLines(text, at, lines, false).lines.join('\n') });
}
