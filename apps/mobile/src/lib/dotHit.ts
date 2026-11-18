/** The dock's geometry the status dot's tap area depends on (dp). */
export const DOCK_PADDING = 4;
export const ITEM_PADDING = 16;
export const DOCK_HEIGHT = 44 + 2 * DOCK_PADDING;
const MIN_TARGET = 48;

/** As wide as the free space right of the last label, so the label is never covered. */
export const DOT_HIT_WIDTH = DOCK_PADDING + ITEM_PADDING;

/** The rest of the 48 dp width reaches out past the pill's edge, where nothing else is. */
export const DOT_HIT_SLOP = {
  right: MIN_TARGET - DOT_HIT_WIDTH,
} as const;
