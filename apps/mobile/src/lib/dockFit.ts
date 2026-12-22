/** The names' size at the phone's normal text size, and the widest one ("Settings") at it. */
export const NAME_SIZE = 12;
const WIDEST_NAME = 47;
const SIDE = 4;

/** Buttons are a share of the screen, capped: six (with Ask) must still fit a 360 screen. */
export function dockFit(screen: number, fontScale: number): { width: number; names: boolean } {
  const width = Math.round(Math.min(screen * 0.155, 68));
  return { width, names: WIDEST_NAME * fontScale + 2 * SIDE <= width };
}
