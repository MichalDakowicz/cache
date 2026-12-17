/**
 * The scroll offset that brings a box (window y and height) into a list (window top and height)
 * at `at` of its height, or null when it is in view (only its top, for a box taller than the list).
 * The box never lands lower than the space below its top allows, so a box that fits shows whole.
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
  const lead = Math.max(0, Math.min(height * at, height - h));
  return Math.max(0, offset + (y - top) - lead);
}
