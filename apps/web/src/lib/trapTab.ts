const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

const stopsOf = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];

/**
 * Focus goes to the control marked `data-autofocus` (a list's checked row), else the first control
 * in the box, or the box itself when it has none.
 */
export function focusInto(box: HTMLElement): void {
  const stops = stopsOf(box);
  (stops.find((s) => s.hasAttribute('data-autofocus')) ?? stops[0] ?? box).focus({
    preventScroll: true,
  });
}

/** Tab and Shift+Tab go round inside the box instead of leaving it. */
export function trapTab(
  e: { key: string; shiftKey: boolean; preventDefault: () => void },
  box: HTMLElement,
): void {
  if (e.key !== 'Tab') return;
  const stops = stopsOf(box);
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return e.preventDefault();
  const at = document.activeElement;
  if (e.shiftKey && (at === first || at === box)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && at === last) {
    e.preventDefault();
    first.focus();
  } else if (!box.contains(at)) {
    e.preventDefault();
    first.focus();
  }
}
