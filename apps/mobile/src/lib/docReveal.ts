/**
 * The scroll offset that brings a box (window y and height) into a list (window top and height)
 * at `at` of its height, or null when it is in view (only its top, for a box taller than the list).
 */
export function revealOffset(
  offset: number,
  top: number,
  height: number,
  y: number,
  h: number,
  at = 0.4,
): number | null {
  const bottom = h <= height ? y + h : y;
  if (y >= top && bottom <= top + height) return null;
  return Math.max(0, offset + (y - top) - height * at);
}
