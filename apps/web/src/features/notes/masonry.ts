export type Placement = { positions: { x: number; y: number }[]; height: number };

/** As many `min`-wide columns as fit, at most `max`, never fewer than one (same rule as CSS `columns: max min`). */
export function columnsFor(width: number, min = 240, max = 4, gap = 12): number {
  if (width <= 0) return 1;
  return Math.max(1, Math.min(max, Math.floor((width + gap) / (min + gap))));
}

export function columnWidth(width: number, columns: number, gap: number): number {
  return (width - gap * (columns - 1)) / columns;
}

/** Each card, in order, goes under the currently shortest column; ties go to the leftmost. */
export function placeCards(
  heights: number[],
  columns: number,
  colWidth: number,
  gap: number,
): Placement {
  const tops = new Array<number>(Math.max(1, columns)).fill(0);
  const positions = heights.map((h) => {
    let c = 0;
    for (let i = 1; i < tops.length; i += 1) if ((tops[i] ?? 0) < (tops[c] ?? 0)) c = i;
    const y = tops[c] ?? 0;
    const at = { x: c * (colWidth + gap), y };
    tops[c] = y + h + gap;
    return at;
  });
  // The trailing gap of a column is not content.
  const tallest = Math.max(...tops);
  return { positions, height: heights.length ? tallest - gap : 0 };
}
