import type { Edit } from './docEdit';

/** A place in the doc's markdown: a line and a character of its raw text. */
export interface Spot {
  row: number;
  col: number;
}

/** A selection across the doc's lines, `from` before `to`. */
export interface Span {
  from: Spot;
  to: Spot;
}

const before = (a: Spot, b: Spot) => a.row < b.row || (a.row === b.row && a.col <= b.col);

/** Puts both ends inside the lines. */
export function clampSpot(lines: string[], spot: Spot): Spot {
  const row = Math.min(Math.max(spot.row, 0), Math.max(lines.length - 1, 0));
  return { row, col: Math.min(Math.max(spot.col, 0), lines[row]?.length ?? 0) };
}

/** The span between two ends of a drag, which may have run backwards. */
export function orderSpan(lines: string[], a: Spot, b: Spot): Span {
  const [x, y] = [clampSpot(lines, a), clampSpot(lines, b)];
  return before(x, y) ? { from: x, to: y } : { from: y, to: x };
}

export const spansLines = (span: Span): boolean => span.from.row !== span.to.row;

export const isEmptySpan = (span: Span): boolean =>
  span.from.row === span.to.row && span.from.col === span.to.col;

/** The selected markdown as it is written, lines joined by line breaks. */
export function spanText(lines: string[], { from, to }: Span): string {
  if (from.row === to.row) return (lines[from.row] ?? '').slice(from.col, to.col);
  return [
    (lines[from.row] ?? '').slice(from.col),
    ...lines.slice(from.row + 1, to.row),
    (lines[to.row] ?? '').slice(0, to.col),
  ].join('\n');
}

/** The lines without the span: the first and last line merge, the caret is where it started. */
export function deleteSpan(lines: string[], { from, to }: Span): Edit {
  const merged = (lines[from.row] ?? '').slice(0, from.col) + (lines[to.row] ?? '').slice(to.col);
  const next = lines.slice();
  next.splice(from.row, to.row - from.row + 1, merged);
  return { lines: next, row: from.row, col: from.col };
}

/** Text typed or pasted at the caret of an edit; line breaks in it make lines. */
export function insertText({ lines, row, col }: Edit, text: string): Edit {
  const line = lines[row] ?? '';
  const parts = text.replace(/\r\n?/g, '\n').split('\n');
  const last = parts[parts.length - 1] ?? '';
  const added = parts.slice();
  added[0] = line.slice(0, col) + (added[0] ?? '');
  added[added.length - 1] = (added.length === 1 ? added[0] : last) + line.slice(col);
  const next = lines.slice();
  next.splice(row, 1, ...added);
  return {
    lines: next,
    row: row + parts.length - 1,
    col: parts.length === 1 ? col + text.length : last.length,
  };
}
