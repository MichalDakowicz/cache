/** The trigger's box, or a point (zero size) when the popover opens from a menu. */
export interface PopAnchor {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PopPlacement {
  left: number;
  /** Set when the popover opens below its trigger; the top edge stays put as it changes height. */
  top?: number;
  /** Set when it opens above, so the bottom edge stays beside the trigger. */
  bottom?: number;
  /** Where it grows from, in the popover's own pixels. */
  origin: string;
  /** Set when the popover cannot be shown whole: its own content scrolls instead. */
  maxHeight?: number;
  /** Set when it is wider than the window leaves room for: it takes the width that fits. */
  width?: number;
}

const EDGE = 12;
const GAP = 8;
/** Below this the popover is not worth squeezing into the space left. */
const MIN_HEIGHT = 160;

/** Which edge of the trigger the popover lines up with; the prototype's `data-left` is 'left'. */
export type PopAlign = 'left' | 'right';

/** A plain copy of a box: a DOMRect cannot be compared or spread. */
export const anchorOf = (r: PopAnchor): PopAnchor => ({
  left: r.left,
  top: r.top,
  right: r.right,
  bottom: r.bottom,
});

type Size = { w: number; h: number };

/** Left or right of the trigger, level with it; null when the width leaves no room either side. */
function beside(a: PopAnchor, { w, h }: Size, view: Size): PopPlacement | null {
  const onLeft = a.left - GAP - w >= EDGE;
  if (!onLeft && a.right + GAP + w + EDGE > view.w) return null;
  const left = onLeft ? a.left - GAP - w : a.right + GAP;
  const shown = Math.min(h, view.h - EDGE * 2);
  const top = Math.max(EDGE, Math.min(a.top, view.h - shown - EDGE));
  const origin = `${onLeft ? w : 0}px ${(a.top + a.bottom) / 2 - top}px`;
  return { left, top, origin, ...(shown < h && { maxHeight: shown }) };
}

/**
 * As the prototype places them: above the trigger when it fits there, else below, right-aligned
 * to the trigger and kept inside the window. It never covers the trigger: with no room above or
 * below it goes beside it, and with no room beside either it takes the larger side and its own
 * content scrolls. A point anchor (from a menu) grows rightwards from the point instead.
 */
export function placePopover(
  a: PopAnchor,
  size: Size,
  view: Size,
  atPoint = false,
  align: PopAlign = 'right',
): PopPlacement {
  // wider than the window minus its edges: narrow it, or the left edge goes negative
  const w = Math.min(size.w, Math.max(view.w - EDGE * 2, 0));
  const h = size.h;
  const fitted = w < size.w ? { width: w } : {};
  const roomBelow = view.h - a.bottom - EDGE;
  const roomAbove = a.top - EDGE;
  const fitsAbove = roomAbove - GAP >= h;
  const fitsBelow = roomBelow - GAP >= h;
  if (!atPoint && !fitsAbove && !fitsBelow) {
    const side = beside(a, { w, h }, view);
    if (side) return { ...side, ...fitted };
  }
  // a menu opens downwards from its point; only a lack of room below turns it over
  const above = atPoint
    ? !fitsBelow && a.top > roomBelow
    : fitsAbove || (!fitsBelow && roomAbove > roomBelow);
  const wanted = atPoint || align === 'left' ? a.left : a.right - w;
  const left = Math.min(Math.max(wanted, EDGE), view.w - w - EDGE);
  const originX = atPoint ? a.left - left : (a.left + a.right) / 2 - left;
  const origin = `${originX}px ${above ? '100%' : '0'}`;
  const room = (above ? roomAbove : roomBelow) - GAP;
  const shown = Math.min(h, Math.max(room, MIN_HEIGHT));
  const maxHeight = shown < h ? { maxHeight: shown } : {};
  if (above) {
    const top = Math.max(EDGE, Math.min(a.top - shown - GAP, view.h - shown - EDGE));
    return { left, bottom: view.h - (top + shown), origin, ...maxHeight, ...fitted };
  }
  return {
    left,
    top: Math.max(EDGE, Math.min(a.bottom + GAP, view.h - shown - EDGE)),
    origin,
    ...maxHeight,
    ...fitted,
  };
}
