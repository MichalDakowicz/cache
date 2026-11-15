export const EASE = 'cubic-bezier(.2,.75,.15,1)';
export const EASE_OUT = 'cubic-bezier(.4,0,1,1)';
export const GROW_MS = 260;
export const SHRINK_MS = 160;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The transform that makes the sheet sit exactly where the card is. */
export function squashTo(card: Box, sheet: Box): string {
  const dx = card.left - sheet.left;
  const dy = card.top - sheet.top;
  return `translate(${dx}px,${dy}px) scale(${card.width / sheet.width},${card.height / sheet.height})`;
}

/** Grows out of the card; with no card to grow from it fades in. */
export function grow(sheet: HTMLElement, card: HTMLElement | null): void {
  const from = card
    ? squashTo(card.getBoundingClientRect(), sheet.getBoundingClientRect())
    : 'translateY(4px)';
  sheet.animate(
    [
      { transform: from, opacity: 0.6 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: GROW_MS, easing: EASE },
  );
}

/** Shrinks back into the card; with no card left it just fades. Resolves when finished. */
export function shrink(sheet: HTMLElement, card: HTMLElement | null): Promise<void> {
  const to = card
    ? {
        transform: squashTo(card.getBoundingClientRect(), sheet.getBoundingClientRect()),
        opacity: 0.4,
      }
    : { transform: 'translateY(4px)', opacity: 0 };
  const animation = sheet.animate([{ transform: 'none', opacity: 1 }, to], {
    duration: SHRINK_MS,
    easing: EASE_OUT,
    fill: 'forwards',
  });
  return animation.finished.then(
    () => undefined,
    () => undefined,
  );
}

/** The element's box if any of it is on screen; one scrolled away or hidden gives null. */
export function seenBox(el: Element | null): Box | null {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.bottom > 0 && r.top < innerHeight ? r : null;
}
