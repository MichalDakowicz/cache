import { pasteLines, pasteTable, splitBroken, type DocEdit } from '@cache/core';
import { replaceRow } from './docCaret';

/**
 * A line's input came back holding line breaks: that is a paste (Enter arrives on its own). The
 * pasted text is what lies between what was before the selection and what was after it; text with
 * tabs on every row becomes a table, anything else splits into lines. When the input's text does
 * not start and end with the line around the selection (a selection event that has not arrived
 * yet), the input's text is taken as the line and split where it breaks.
 */
export function pasteEdit(
  lines: string[],
  row: number,
  prefix: number,
  before: string,
  native: string,
  sel: { start: number; end: number } | undefined,
): DocEdit {
  const text = native.replace(/\r\n?/g, '\n');
  const head = sel ? before.slice(0, sel.start) : '';
  const tail = sel ? before.slice(sel.end) : '';
  const fits =
    sel !== undefined &&
    sel.start <= sel.end &&
    sel.end <= before.length &&
    text.length >= head.length + tail.length &&
    text.startsWith(head) &&
    text.endsWith(tail);
  if (!fits) {
    const whole = replaceRow(lines, row, (lines[row] ?? '').slice(0, prefix) + text);
    return splitBroken(whole, row, caretAfterPaste(before, text));
  }
  const pasted = text.slice(head.length, text.length - tail.length);
  const start = prefix + sel.start;
  const end = prefix + sel.end;
  const grid = pasted.includes('\t') ? pasteTable(lines, row, start, end, pasted) : null;
  return grid ?? pasteLines(lines, row, start, end, pasted);
}

/**
 * The caret's column on the last line of a paste whose selection was not known: before the text
 * that was after it already (the longest end the line had, never reaching into what stayed in front).
 */
function caretAfterPaste(before: string, text: string): number {
  const last = text.slice(text.lastIndexOf('\n') + 1);
  let head = 0;
  while (head < before.length && before[head] === text[head]) head++;
  const most = Math.min(last.length, before.length - head);
  let tail = 0;
  while (tail < most && before[before.length - 1 - tail] === last[last.length - 1 - tail]) tail++;
  return last.length - tail;
}
