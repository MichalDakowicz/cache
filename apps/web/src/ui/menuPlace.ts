export const MENU_EDGE = 8;

export interface MenuPlace {
  left: number;
  top: number;
  flipX: boolean;
  flipY: boolean;
}

/** Where a w x h menu opened at (x, y) goes: flipped to the other side of the point when it would
 * leave the window, then held inside the window edge margin on both sides. */
export function placeMenu(
  x: number,
  y: number,
  w: number,
  h: number,
  viewW: number,
  viewH: number,
): MenuPlace {
  const flipX = x + w > viewW - MENU_EDGE;
  const flipY = y + h > viewH - MENU_EDGE;
  const inside = (at: number, size: number, view: number) =>
    Math.max(MENU_EDGE, Math.min(at, view - MENU_EDGE - size));
  return {
    left: inside(flipX ? x - w : x, w, viewW),
    top: inside(flipY ? y - h : y, h, viewH),
    flipX,
    flipY,
  };
}
