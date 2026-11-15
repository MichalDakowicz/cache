const TINT = 'ask-passage';
const HOLD_MS = 2200;

/** Scrolls the first row to the middle and tints all of them for a moment. */
export function tintRows(rows: HTMLElement[]): void {
  const first = rows[0];
  if (!first) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  first.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  rows.forEach((r) => r.classList.add(TINT));
  setTimeout(() => rows.forEach((r) => r.classList.remove(TINT)), HOLD_MS);
}
