export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** A swipe pages when it went this far (of the width) or this fast (px per ms). */
const PAGE_FRACTION = 0.25;
const PAGE_SPEED = 0.5;
/** Travel (px) before a sideways move counts as a swipe. */
const SLOP = 6;

// `+ 0` turns -0 into 0
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n)) + 0;

export const clampZoom = (scale: number): number => clamp(scale, MIN_ZOOM, MAX_ZOOM);

/** The zoom of a pinch: the zoom it started at, scaled by how far the fingers moved apart. */
export const pinchZoom = (start: number, startGap: number, gap: number): number =>
  startGap > 0 ? clampZoom((start * gap) / startGap) : start;

/** How far a zoomed picture may be dragged from the centre before its edge shows. */
export const panLimit = (zoom: number, size: number): number => ((zoom - 1) * size) / 2;

export function clampPan(
  zoom: number,
  box: { w: number; h: number },
  at: { x: number; y: number },
): { x: number; y: number } {
  const x = panLimit(zoom, box.w);
  const y = panLimit(zoom, box.h);
  return { x: clamp(at.x, -x, x), y: clamp(at.y, -y, y) };
}

/** What a touch is so far: a swipe between pictures, a pinch or drag of a zoomed one, or nothing yet. */
export type Claim = 'swipe' | 'zoom' | null;

/**
 * What the viewer takes this move as: a pinch or any drag when zoomed, or a mostly sideways one at
 * 1×. Once a touch has zoomed it never becomes a swipe: what its fingers drift must not page.
 */
export function claimMove(
  was: Claim,
  fingers: number,
  zoom: number,
  g: { dx: number; dy: number },
): Claim {
  if (was === 'zoom' || fingers > 1 || zoom > 1) return 'zoom';
  if (was === 'swipe') return 'swipe';
  return Math.abs(g.dx) > SLOP && Math.abs(g.dx) > Math.abs(g.dy) ? 'swipe' : null;
}

/** Which page a swipe lands on: -1 before, 1 after, 0 stays. `dx` is the finger's travel, `vx` its speed. */
export function swipePage(
  dx: number,
  vx: number,
  width: number,
  room: { before: boolean; after: boolean },
): -1 | 0 | 1 {
  const far = Math.abs(dx) > width * PAGE_FRACTION || Math.abs(vx) > PAGE_SPEED;
  if (!far || dx === 0) return 0;
  // a finger moving left brings the next page
  const by = dx < 0 ? 1 : -1;
  return (by === 1 ? room.after : room.before) ? by : 0;
}

/** Page travel with a rubber band where there is no neighbour: a third of the finger's move. */
export function pageDrag(dx: number, room: { before: boolean; after: boolean }): number {
  const blocked = dx > 0 ? !room.before : !room.after;
  return blocked ? dx / 3 : dx;
}

/** Where a settle animation leaves the viewer: the page it landed on, or null when it was cut short (a new touch, the viewer closing). */
export const landedPage = (finished: boolean, by: -1 | 0 | 1): -1 | 0 | 1 | null =>
  finished ? by : null;
