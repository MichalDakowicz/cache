/** How long the dot's caption stays up when nobody taps again. */
export const CAPTION_MS = 4000;

/**
 * The phone has no hover: a tap on the status dot shows its caption, a second tap while it shows
 * does what a click does on the desktop. The caption goes by itself after a while.
 */
export function createDotTap(
  show: (shown: boolean) => void,
  act: () => void,
  ms: number = CAPTION_MS,
) {
  let shown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hide = () => {
    clearTimeout(timer);
    shown = false;
    show(false);
  };
  return {
    tap: () => {
      if (shown) {
        hide();
        act();
        return;
      }
      shown = true;
      show(true);
      timer = setTimeout(hide, ms);
    },
    hide,
  };
}
