import { joinImages, splitImages } from '@cache/core';
import { addTextLines } from '../notes/noteFrame';

/**
 * A doc's text with the picture `lines` as their own lines after the text line `row` (the caret's),
 * or at the end of the text when no line was being edited. Header and attachment lines stay apart.
 */
export function insertPicked(body: string, lines: string[], row: number | null): string {
  const frame = splitImages(body);
  const text = frame.text.split('\n');
  if (row === null || row < 0 || row >= text.length) return addTextLines(body, lines);
  text.splice(row + 1, 0, ...lines);
  return joinImages({ ...frame, text: text.join('\n') });
}
