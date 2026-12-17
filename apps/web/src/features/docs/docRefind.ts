import { caretRow } from '../sync/caretRow';
import type { Spot } from './docSpan';

/** Where a place in `before` is in `now`, or null (the end of the doc) when its line is gone. */
export function refind(before: string[], now: string[], at: Spot): Spot | null {
  const was = before[at.row] ?? '';
  const row = caretRow(before, now, at.row);
  const line = now[row];
  if (line === was) return { row, col: at.col };
  // typed on since: after it, never inside what was written
  if (line?.startsWith(was)) return { row, col: line.length };
  if (!was) return null;
  // the same line, counted among identical ones; never another copy of it
  const nth = before.slice(0, at.row).filter((l) => l === was).length;
  const moved = now.flatMap((l, i) => (l === was ? [i] : []))[nth] ?? -1;
  return moved < 0 ? null : { row: moved, col: at.col };
}
