import { EASE, EASE_OUT } from '../notes/sheetMotion';

export const OPEN_MS = 220;
export const CLOSE_MS = 140;

export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animateIn(el: HTMLElement): void {
  if (calm()) return;
  el.animate(
    [
      { opacity: 0, transform: 'translateY(8px) scale(.98)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: OPEN_MS, easing: EASE },
  );
}

export function animateOut(el: HTMLElement): void {
  if (calm()) return;
  el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px)' }], {
    duration: CLOSE_MS,
    easing: EASE_OUT,
    fill: 'forwards',
  });
}
