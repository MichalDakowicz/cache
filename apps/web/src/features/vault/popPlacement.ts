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
}

const EDGE = 12;
const GAP = 8;

/** A plain copy of a box: a DOMRect cannot be compared or spread. */
export const anchorOf = (r: PopAnchor): PopAnchor => ({
  left: r.left,
  top: r.top,
  right: r.right,
  bottom: r.bottom,
});

/**
 * As the prototype places them: above the trigger when it fits there (or when there is more
 * room above than below), right-aligned to the trigger and kept inside the window. A point
 * anchor (from a menu) grows rightwards from the point instead.
 */
export function placePopover(
  a: PopAnchor,
  size: { w: number; h: number },
  view: { w: number; h: number },
  atPoint = false,
): PopPlacement {
  const { w, h } = size;
  const roomBelow = view.h - a.bottom - EDGE;
  // a menu opens downwards from its point; only a lack of room below turns it over
  const above = atPoint
    ? roomBelow < h && a.top > roomBelow
    : a.top - EDGE >= h || a.top > roomBelow;
  const wanted = atPoint ? a.left : a.right - w;
  const left = Math.min(Math.max(wanted, EDGE), view.w - w - EDGE);
  const originX = atPoint ? a.left - left : (a.left + a.right) / 2 - left;
  const origin = `${originX}px ${above ? '100%' : '0'}`;
  if (above) {
    const top = Math.max(EDGE, Math.min(a.top - h - GAP, view.h - h - EDGE));
    return { left, bottom: view.h - (top + h), origin };
  }
  return { left, top: Math.max(EDGE, Math.min(a.bottom + GAP, view.h - h - EDGE)), origin };
}
