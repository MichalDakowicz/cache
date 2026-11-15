import { useLayoutEffect, useRef } from 'react';

/** Marks the element `data-cut` while its content is taller than its cap, so only then it fades. */
export function useCut<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mark = () => el.toggleAttribute('data-cut', el.scrollHeight > el.clientHeight + 1);
    mark();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(mark);
    watch.observe(el);
    return () => watch.disconnect();
  });
  return ref;
}
