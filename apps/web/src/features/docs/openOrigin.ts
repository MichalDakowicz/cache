import type { Box } from '../notes/sheetMotion';

/** What opens a doc: its card, a palette row, a source or recent row. */
const OPENERS = '[data-doc-id], .p-row, .ask-row';
const FRESH_MS = 800;

let last: { box: Box; at: number } | null = null;

const remember = (el: Element | null | undefined) => {
  const r = el?.getBoundingClientRect();
  last = r ? { box: { left: r.left, top: r.top, width: r.width, height: r.height }, at: Date.now() } : null;
};

/**
 * Notes where the last click (or Enter in the palette) landed, so a doc opened a moment later can
 * grow from that card or row. Anything else clears it: a link, history or a reload has no origin.
 */
export function watchOrigins(): () => void {
  const down = (e: PointerEvent) => remember((e.target as Element | null)?.closest(OPENERS));
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    const target = e.target as Element | null;
    remember(target?.closest('.palette')?.querySelector('.p-row[aria-selected=true]'));
  };
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('keydown', key, true);
  return () => {
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('keydown', key, true);
  };
}

/** The box a doc opening now grows from, if the user just clicked something that opens it. */
export function takeOrigin(now = Date.now()): Box | null {
  const taken = last && now - last.at < FRESH_MS ? last.box : null;
  last = null;
  return taken;
}
