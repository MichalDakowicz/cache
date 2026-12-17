/** The scroll offset is read in steps of this many px; a card's images follow the step. */
export const SCROLL_STEP = 160;
/** Cards this far (px) beyond the screen already show their images. */
export const IMAGE_MARGIN = 480;

/** Whether a card (top in window coordinates, height) is on screen or within the margin of it. */
export const nearScreen = (top: number, height: number, screen: number): boolean =>
  top < screen + IMAGE_MARGIN && top + height > -IMAGE_MARGIN;
