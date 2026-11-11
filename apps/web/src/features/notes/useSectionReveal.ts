import { useEffect, useRef, type RefObject } from 'react';
import { halfwayScrollTop, type Section } from './sectionRules';

const GROW_MS = 240;

/**
 * Once a section has grown open and its items are in, scrolls the app's own scroller so the
 * label row sits halfway down; with reduced motion it jumps.
 */
export function useSectionReveal(
  section: Section | null,
  ready: boolean,
  row: RefObject<HTMLElement>,
) {
  const revealed = useRef<Section | null>(null);
  useEffect(() => {
    if (!section) {
      revealed.current = null;
      return;
    }
    if (!ready || revealed.current === section) return;
    revealed.current = section;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(
      () => {
        const label = row.current;
        const box = label?.closest<HTMLElement>('.cs');
        if (!label || !box) return;
        const top = halfwayScrollTop({
          rowTop: label.getBoundingClientRect().top,
          boxTop: box.getBoundingClientRect().top,
          boxHeight: box.clientHeight,
          scrollTop: box.scrollTop,
          maxScroll: box.scrollHeight - box.clientHeight,
        });
        box.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
      },
      reduced ? 0 : GROW_MS,
    );
    return () => clearTimeout(timer);
  }, [section, ready, row]);
}
