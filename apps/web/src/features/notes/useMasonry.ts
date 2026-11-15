import { useLayoutEffect, useRef } from 'react';
import { clearBox, layoutBox, type MasonryBox, type Memo } from './masonryBox';

/**
 * Places the container's children shortest-column-first with absolute offsets, so the DOM
 * never moves. Runs before paint on every render and whenever the container or a card resizes.
 * Disabled (list layout) it removes every inline style it set and ignores observer callbacks.
 */
export function useMasonry<T extends HTMLElement>(enabled: boolean) {
  const ref = useRef<T>(null);
  const run = useRef<() => void>(() => {});
  const watch = useRef<ResizeObserver | null>(null);
  const seen = useRef(new Set<Element>());
  const memo = useRef<Memo>({ width: 0, placed: false });

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const target = box as unknown as MasonryBox;
    // The observer outlives renders, so swap what it calls rather than leave a stale closure.
    run.current = enabled
      ? () => layoutBox(target, parseFloat(getComputedStyle(box).columnGap) || 0, memo.current)
      : () => clearBox(target, memo.current);
    if (!watch.current && typeof ResizeObserver !== 'undefined') {
      watch.current = new ResizeObserver(() => run.current());
      watch.current.observe(box);
    }
    const now = new Set<Element>(Array.from(box.children));
    for (const el of now) if (!seen.current.has(el)) watch.current?.observe(el);
    for (const el of seen.current) if (!now.has(el)) watch.current?.unobserve(el);
    seen.current = now;
    run.current();
  });

  useLayoutEffect(
    () => () => {
      watch.current?.disconnect();
      watch.current = null;
      seen.current = new Set();
    },
    [],
  );

  return ref;
}
