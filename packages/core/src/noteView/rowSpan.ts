import { markdownPrefix, type Edit, type Row } from './bodyBlocks';
import { markers } from './orderedMarkers';

/** A place in a note body: a row (by position) and a character of its text. */
export interface RowSpot {
  index: number;
  col: number;
}

/** A selection across rows, `from` before `to`. */
export interface RowSpan {
  from: RowSpot;
  to: RowSpot;
}

const clamp = (rows: Row[], spot: RowSpot): RowSpot => {
  const index = Math.min(Math.max(spot.index, 0), Math.max(rows.length - 1, 0));
  return { index, col: Math.min(Math.max(spot.col, 0), rows[index]?.text.length ?? 0) };
};

/** The span between the two ends of a drag, which may have run backwards. */
export function orderRowSpan(rows: Row[], a: RowSpot, b: RowSpot): RowSpan {
  const [x, y] = [clamp(rows, a), clamp(rows, b)];
  return x.index < y.index || (x.index === y.index && x.col <= y.col)
    ? { from: x, to: y }
    : { from: y, to: x };
}

/**
 * The selected markdown. A row taken from its start brings its list marker; one entered mid-text
 * brings only the text.
 */
export function rowSpanText(rows: Row[], { from, to }: RowSpan): string {
  if (from.index === to.index && from.col === to.col) return '';
  const labels = markers(rows);
  const lines: string[] = [];
  for (let i = from.index; i <= to.index; i++) {
    const row = rows[i];
    if (!row) continue;
    const start = i === from.index ? from.col : 0;
    const end = i === to.index ? to.col : row.text.length;
    const taken = start === 0 && (i !== to.index || end > 0);
    lines.push((taken ? markdownPrefix(row, labels[i]) : '') + row.text.slice(start, end));
  }
  return lines.join('\n');
}

/** The rows without the span: the first and last row merge into the first, the caret where it started. */
export function deleteRowSpan(rows: Row[], { from, to }: RowSpan): Edit {
  const first = rows[from.index];
  if (!first) return { rows };
  const merged = {
    ...first,
    text: first.text.slice(0, from.col) + (rows[to.index]?.text.slice(to.col) ?? ''),
  };
  return {
    rows: [...rows.slice(0, from.index), merged, ...rows.slice(to.index + 1)],
    focus: { id: first.id, offset: from.col },
  };
}
