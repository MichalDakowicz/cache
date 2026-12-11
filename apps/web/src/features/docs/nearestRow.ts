import { cellColumn, cellValue, type TableSpan } from '../../lib/mdTable';

export interface RowBox {
  row: number;
  top: number;
  bottom: number;
}

/** The row a click on the doc's own surface (margins between rows) belongs to: the closest by vertical distance. Null below the last row, where a click means "write at the end". */
export function nearestRow(boxes: RowBox[], y: number): RowBox | null {
  const last = boxes[boxes.length - 1];
  if (!last || y > last.bottom) return null;
  let best: RowBox | null = null;
  let gap = Infinity;
  for (const b of boxes) {
    const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
    if (d < gap) {
      gap = d;
      best = b;
    }
  }
  return best;
}

/** Where a click below a table lands: the end of the last cell it shows (the last body row, else the header; never the separator, never a cell past the header's columns). */
export function tableEnd(lines: string[], table: TableSpan): { row: number; col: number } {
  const row = table.end > table.start + 2 ? table.end - 1 : table.start;
  const line = lines[row] ?? '';
  const last = table.aligns.length - 1;
  return { row, col: cellColumn(line, last, cellValue(line, last).length) };
}
