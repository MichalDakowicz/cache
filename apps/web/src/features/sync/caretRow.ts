import { diffHunks } from '@cache/core';

/**
 * Where the caret's line is in the new text: lines inserted or removed above it shift it, and a
 * line that was itself rewritten keeps its place within the rewritten block.
 */
export function caretRow(before: string[], after: string[], row: number): number {
  let shift = 0;
  for (const h of diffHunks(before, after)) {
    if (row < h.aStart) break;
    if (row >= h.aEnd) {
      shift += h.bEnd - h.bStart - (h.aEnd - h.aStart);
      continue;
    }
    const inside = h.bStart + (row - h.aStart);
    return Math.max(
      0,
      Math.min(h.bEnd > h.bStart ? Math.min(inside, h.bEnd - 1) : h.bStart, after.length - 1),
    );
  }
  return Math.max(0, Math.min(row + shift, after.length - 1));
}
