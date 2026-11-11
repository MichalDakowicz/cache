import { onEdgeLine } from '../notes/rowCaret';

/**
 * Where a plain arrow key takes the caret when it sits at the edge of its line: onto the
 * neighbouring line, or null when the key just moves inside the line.
 */
export function arrowTarget(
  key: string,
  lines: string[],
  row: number,
  start: number,
  el: HTMLElement | null,
): { row: number; col: number } | null {
  const length = (at: number) => lines[at]?.length ?? 0;
  if (key === 'arrowup' && row > 0 && el && onEdgeLine(el, 'first')) {
    return { row: row - 1, col: Math.min(start, length(row - 1)) };
  }
  if (key === 'arrowdown' && row < lines.length - 1 && el && onEdgeLine(el, 'last')) {
    return { row: row + 1, col: Math.min(start, length(row + 1)) };
  }
  if (key === 'arrowleft' && start === 0 && row > 0) return { row: row - 1, col: length(row - 1) };
  if (key === 'arrowright' && start === length(row) && row < lines.length - 1) {
    return { row: row + 1, col: 0 };
  }
  return null;
}
