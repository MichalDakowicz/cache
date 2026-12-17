import type { DocLineKind } from '@cache/core';

export interface LineType {
  size: number;
  /** Line height in px. */
  lh: number;
  weight: 400 | 600;
  top: number;
  bottom: number;
}

/** Board 27's prose: 15/1.7, h1 26, h2 19; h3 and below as the web's (16, semibold). */
export function lineType(kind: DocLineKind, level: number): LineType {
  if (kind === 'h') {
    if (level === 1) return { size: 26, lh: 31, weight: 600, top: 8, bottom: 8 };
    if (level === 2) return { size: 19, lh: 25, weight: 600, top: 24, bottom: 8 };
    return { size: 16, lh: 24, weight: 600, top: 12, bottom: 4 };
  }
  if (kind === 'ul' || kind === 'ol' || kind === 'task')
    return { size: 15, lh: 26, weight: 400, top: 0, bottom: 4 };
  return { size: 15, lh: 26, weight: 400, top: 0, bottom: 0 };
}
