import { classify } from './docLines';
import type { Edit } from './docEdit';
import {
  emptyRow,
  looksLikeHeader,
  separatorAligns,
  separatorRow,
  splitRow,
  tsvToTable,
} from '../../lib/mdTable';

const splice = (lines: string[], at: number, remove: number, ...add: string[]) => {
  const next = lines.slice();
  next.splice(at, remove, ...add);
  return next;
};

/** The end (exclusive) of the table that starts at `start`. */
function tableEnd(lines: string[], start: number): number {
  const info = classify(lines);
  let end = start;
  while (end < lines.length && info[end]!.table === start) end++;
  return end;
}

/** Index of the cell the caret is in. */
function cellAt(line: string, col: number): number {
  const cells = splitRow(line);
  const i = cells.findIndex((c) => col >= c.lo && col <= c.hi);
  return i < 0 ? cells.length - 1 : i;
}

const columnsOf = (lines: string[], start: number) => splitRow(lines[start]!).length;
export const isEmptyRow = (line: string) => splitRow(line).every((c) => !c.text);

/** Where the caret goes in cell `i` of a row: its text start. */
const spot = (line: string, i: number) => splitRow(line)[i]?.from ?? line.length;

/** Tab / Shift+Tab inside a table: next or previous cell; past the last cell adds a row. */
export function tableTab(lines: string[], row: number, col: number, back: boolean): Edit | null {
  const start = classify(lines)[row]!.table;
  if (start < 0) return null;
  const end = tableEnd(lines, start);
  const cell = cellAt(lines[row]!, col);
  const here = (r: number, i: number): Edit => ({ lines, row: r, col: spot(lines[r]!, i) });
  if (!back) {
    if (cell + 1 < splitRow(lines[row]!).length) return here(row, cell + 1);
    const nextRow = row === start ? start + 2 : row + 1;
    if (nextRow < end) return here(nextRow, 0);
    return addRowAfter(lines, start, end - 1);
  }
  if (cell > 0) return here(row, cell - 1);
  const prev = row === start + 2 ? start : row - 1;
  if (row === start || prev < start) return null;
  return here(prev, splitRow(lines[prev]!).length - 1);
}

function addRowAfter(lines: string[], start: number, after: number): Edit {
  const fresh = emptyRow(columnsOf(lines, start));
  return { lines: splice(lines, after + 1, 0, fresh), row: after + 1, col: spot(fresh, 0) };
}

/** Enter inside a table: a new empty row below (below the separator from the header); an empty last row ends the table. */
export function tableEnter(lines: string[], row: number): Edit | null {
  const start = classify(lines)[row]!.table;
  if (start < 0) return null;
  const end = tableEnd(lines, start);
  if (row === end - 1 && row > start + 1 && isEmptyRow(lines[row]!)) {
    return { lines: splice(lines, row, 1, ''), row, col: 0 };
  }
  return addRowAfter(lines, start, row <= start + 1 ? start + 1 : row);
}

/** Backspace at the start of a table row: removes an empty body row, otherwise does nothing. */
export function tableBackspace(lines: string[], row: number): Edit | null {
  const start = classify(lines)[row]!.table;
  if (start < 0) return null;
  if (row > start + 1 && isEmptyRow(lines[row]!)) {
    return { lines: splice(lines, row, 1), row: row - 1, col: lines[row - 1]!.length };
  }
  return { lines, row, col: 0 };
}

/** A header row typed and entered: the separator and a first body row follow. */
export function headerEnter(lines: string[], row: number, col: number): Edit | null {
  const text = lines[row] ?? '';
  const info = classify(lines)[row]!;
  if (info.kind !== 'p' || col < text.length || !looksLikeHeader(text)) return null;
  if (separatorAligns(lines[row + 1] ?? '')) return null;
  const n = splitRow(text).length;
  const body = emptyRow(n);
  return {
    lines: splice(lines, row, 1, text, separatorRow(n), body),
    row: row + 2,
    col: spot(body, 0),
  };
}

/** `/table` entered on its own line: a 2x2 table with the caret in the first header cell. */
export function slashTable(lines: string[], row: number): Edit | null {
  if (classify(lines)[row]!.kind !== 'p' || (lines[row] ?? '').trim() !== '/table') return null;
  const head = emptyRow(2);
  return {
    lines: splice(lines, row, 1, head, separatorRow(2), emptyRow(2)),
    row,
    col: spot(head, 0),
  };
}

/** Pasted spreadsheet text becomes a table, replacing the line when it is empty, else below it. */
export function pasteTable(
  lines: string[],
  row: number,
  start: number,
  end: number,
  pasted: string,
): Edit | null {
  const table = tsvToTable(pasted);
  const info = classify(lines)[row]!;
  if (!table || info.kind === 'code' || info.kind === 'fence') return null;
  const text = lines[row] ?? '';
  const rest = text.slice(0, start) + text.slice(end);
  const last = table[table.length - 1]!;
  if (!rest.trim()) {
    return {
      lines: splice(lines, row, 1, ...table),
      row: row + table.length - 1,
      col: last.length,
    };
  }
  return {
    lines: splice(lines, row, 1, rest, '', ...table),
    row: row + table.length + 1,
    col: last.length,
  };
}
