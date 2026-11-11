import type { Edit } from './docEdit';
import { classify } from './docLines';
import { isEmptyRow, tableEnd } from './docTable';

/** What a Backspace or Delete does around a table, and the table selection it leaves behind. */
export interface TableDelete {
  /** First line of the selected table, or -1. */
  sel: number;
  /** The text change, or null when the key only selects. */
  edit: Edit | null;
}

const without = (lines: string[], from: number, to: number, ...add: string[]) => {
  const next = lines.slice();
  next.splice(from, to - from, ...add);
  return next;
};

/** Backspace in the first header cell of a table with an empty header and no body: the table becomes one empty line. */
export function removeEmptyTable(lines: string[], row: number, cell: number): Edit | null {
  const start = classify(lines)[row]!.table;
  if (start < 0 || row !== start || cell !== 0 || tableEnd(lines, start) !== start + 2) return null;
  if (!isEmptyRow(lines[start]!)) return null;
  return { lines: without(lines, start, start + 2, ''), row: start, col: 0 };
}

/**
 * Backspace on the empty line below a table, or Delete on the empty line above one, selects the
 * table; the next Backspace or Delete removes it and keeps the empty line. Any other key is not ours.
 */
export function tableDelete(
  lines: string[],
  row: number,
  key: string,
  selected: number,
): TableDelete | null {
  const infos = classify(lines);
  const sel = selected >= 0 && infos[selected]?.table === selected ? selected : -1;
  if (sel >= 0) {
    if (key !== 'backspace' && key !== 'delete') return null;
    const next = without(lines, sel, tableEnd(lines, sel));
    return { sel: -1, edit: { lines: next, row: sel < row ? sel : row, col: 0 } };
  }
  if ((lines[row] ?? '') !== '') return null;
  if (key === 'backspace' && row > 0 && infos[row - 1]!.kind === 'table') {
    return { sel: infos[row - 1]!.table, edit: null };
  }
  if (key === 'delete' && infos[row + 1]?.kind === 'table') {
    return { sel: infos[row + 1]!.table, edit: null };
  }
  return null;
}
