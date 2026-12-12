import { cellIndexAt, cellOffset } from './mdTable';
import type { Edit } from './docEdit';
import { classify } from './docLines';
import { removeEmptyTable } from './docTableDelete';
import { tableBackspace, tableEnter, tableLeave, tableTab, tableVertical } from './docTable';

/** Where the caret sits: a plain line (`cell` -1, `offset` in the line) or inside a table cell. */
export interface Spot {
  row: number;
  cell: number;
  offset: number;
}

/** A column of a line as a spot; in a table that is the cell it falls in. The separator row is never a spot. */
export function spotAt(lines: string[], row: number, col: number): Spot {
  const infos = classify(lines);
  const info = infos[row];
  if (info?.kind !== 'table') return { row, cell: -1, offset: col };
  const start = info.table;
  const r = row === start + 1 ? (infos[start + 2]?.table === start ? start + 2 : start) : row;
  const cell = cellIndexAt(lines[r]!, col);
  return { row: r, cell, offset: cellOffset(lines[r]!, cell, col) };
}

export interface CellKey {
  key: string;
  shift: boolean;
  collapsed: boolean;
  start: number;
  /** Whether the caret is on the cell's first and last visual lines. */
  top: boolean;
  bottom: boolean;
}

/** What a key does in a cell: an edit, null (handled, nothing to do) or undefined (the cell takes it). */
export function cellKey(
  k: CellKey,
  lines: string[],
  row: number,
  cell: number,
): Edit | null | undefined {
  const at = k.collapsed;
  switch (k.key) {
    case 'tab':
      return tableTab(lines, row, cell, k.shift);
    case 'enter':
      return tableEnter(lines, row);
    case 'escape':
      return tableLeave(lines, row);
    case 'backspace':
      return at && k.start === 0
        ? (tableBackspace(lines, row) ?? removeEmptyTable(lines, row, cell) ?? undefined)
        : undefined;
    case 'arrowdown':
      return at && k.bottom ? tableVertical(lines, row, cell, true) : undefined;
    case 'arrowup':
      return at && k.top ? tableVertical(lines, row, cell, false) : undefined;
    default:
      return undefined;
  }
}
