import { pasteLines, pasteTable, splitBroken, type DocEdit } from '@cache/core';
import { replaceRow } from './docCaret';

/**
 * A line's input came back holding line breaks: that is a paste (Enter arrives on its own). The
 * pasted text is what lies between what was before the selection and what was after it; text with
 * tabs on every row becomes a table, anything else splits into lines.
 */
export function pasteEdit(
  lines: string[],
  row: number,
  prefix: number,
  before: string,
  text: string,
  sel: { start: number; end: number } | undefined,
): DocEdit {
  const after = sel ? before.length - sel.end : -1;
  const from = sel?.start ?? 0;
  if (!sel || after < 0 || text.length - after < from) {
    const whole = replaceRow(lines, row, (lines[row] ?? '').slice(0, prefix) + text);
    return splitBroken(whole, row, prefix + text.indexOf('\n'));
  }
  const pasted = text.slice(from, text.length - after);
  const start = prefix + from;
  const end = prefix + sel.end;
  const grid = pasted.includes('\t') ? pasteTable(lines, row, start, end, pasted) : null;
  return grid ?? pasteLines(lines, row, start, end, pasted);
}
