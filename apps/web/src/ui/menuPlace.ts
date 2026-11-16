export const MENU_EDGE = 8;

export interface MenuPlace {
  left: number;
  top: number;
  flipX: boolean;
  flipY: boolean;
}

/** Where a w x h menu opened at (x, y) goes: flipped to the other side of the point when it would
 * leave the window, kept off the near edge by the margin, and pulled back only when the far side
 * would still end outside the window (a menu as wide as a phone screen). */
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
  const inside = (at: number, size: number, view: number) => {
    const start = Math.max(MENU_EDGE, at);
    return start + size > view ? Math.max(MENU_EDGE, view - MENU_EDGE - size) : start;
  };
  return {
    left: inside(flipX ? x - w : x, w, viewW),
    top: inside(flipY ? y - h : y, h, viewH),
    flipX,
    flipY,
  };
}
