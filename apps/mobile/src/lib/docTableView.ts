import { cellShown, separatorAligns, splitTableRow, type Align } from '@cache/core';

export interface TableRowView {
  row: number;
  head: boolean;
  cells: string[];
}

export interface TableView {
  aligns: Align[];
  rows: TableRowView[];
  /** Column widths in px: wide enough for the longest cell up to a cap, the table scrolls sideways beyond the screen. */
  widths: number[];
}

const CHAR = 8;
const PAD = 24;

/** A table's lines as a grid (header and body rows, the separator row left out). */
export function tableView(lines: string[], start: number, end: number): TableView {
  const aligns = separatorAligns(lines[start + 1] ?? '') ?? [];
  const rows: TableRowView[] = [];
  for (let row = start; row < end; row++) {
    if (row === start + 1) continue;
    const cells = splitTableRow(lines[row] ?? '').map((c) => cellShown(c.text));
    rows.push({ row, head: row === start, cells: aligns.map((_, i) => cells[i] ?? '') });
  }
  const widths = aligns.map((_, i) =>
    Math.min(
      240,
      Math.max(88, Math.max(...rows.map((r) => (r.cells[i] ?? '').length)) * CHAR + PAD),
    ),
  );
  return { aligns, rows, widths };
}
