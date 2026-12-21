import type { Edit as DocEdit } from '../docs/edit/docEdit';
import { classify, type LineInfo } from '../docs/edit/docLines';

/** A caret in a doc's lines: the line and the character in it. */
export interface CaretAt {
  row: number;
  col: number;
}

/** The last line of the table or code block `row` is in: an image never splits one. */
function blockEnd(infos: LineInfo[], row: number): number {
  const { table, block } = infos[row]!;
  if (table < 0 && block < 0) return row;
  let end = row;
  while (
    infos[end + 1] &&
    (table >= 0 ? infos[end + 1]!.table === table : infos[end + 1]!.block === block)
  )
    end++;
  return end;
}

/**
 * Image lines put on lines of their own at the caret, splitting the line it is in. The caret ends
 * on the line after them. With no caret (`at` null) they go at the end of the doc (row -1).
 */
export function insertImageLines(lines: string[], at: CaretAt | null, add: string[]): DocEdit {
  const infos = classify(lines);
  if (!at) {
    let end = lines.length;
    while (end > 0 && !lines[end - 1]!.trim()) end--;
    return { lines: [...lines.slice(0, end), ...add], row: -1, col: 0 };
  }
  let row = Math.min(Math.max(at.row, 0), lines.length - 1);
  const info = infos[row]!;
  const whole = info.table >= 0 || info.block >= 0 || info.kind === 'image';
  if (whole) row = blockEnd(infos, row);
  const text = lines[row] ?? '';
  const col = whole ? text.length : at.col;
  const atStart = col <= infos[row]!.marker && text.slice(infos[row]!.marker).trim() !== '';
  const before = atStart ? '' : text.slice(0, col);
  const after = atStart ? text : text.slice(col);
  const head = before.trim() ? [before] : [];
  const tail = after.trim() ? [after] : [];
  const next = lines.slice();
  next.splice(row, 1, ...head, ...add, ...tail);
  const below = row + head.length + add.length;
  const kind = next[below] === undefined ? 'image' : classify(next)[below]!.kind;
  if (kind === 'image') next.splice(below, 0, '');
  return { lines: next, row: below, col: 0 };
}
