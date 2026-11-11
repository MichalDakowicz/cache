import { useEffect, useRef, type RefObject } from 'react';
import { halfwayScrollTop, pendingReveal, type Section } from './sectionRules';

const GROW_MS = 240;
const SCROLLS = /auto|scroll|overlay/;

/** The nearest ancestor that really scrolls; the document when none does. */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (SCROLLS.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * When a section is opened and its items are in, scrolls the page so the label row sits halfway
 * down; with reduced motion it jumps. One reveal per opening: a section that is already open
 * does not scroll again when the page remounts or rerenders.
 */
export function useSectionReveal(
  section: Section | null,
  ready: boolean,
  row: RefObject<HTMLElement>,
) {
  const previous = useRef(section);
  const pending = useRef<Section | null>(null);
  useEffect(() => {
    pending.current = pendingReveal(previous.current, section, pending.current);
    previous.current = section;
  }, [section]);

  useEffect(() => {
    if (!section || !ready || pending.current !== section) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(
      () => {
        const label = row.current;
        if (!label) return;
        pending.current = null;
        const box = scrollerOf(label);
        const page = box === document.scrollingElement || box === document.documentElement;
        const top = halfwayScrollTop({
          rowTop: label.getBoundingClientRect().top,
          boxTop: page ? 0 : box.getBoundingClientRect().top,
          boxHeight: box.clientHeight,
          scrollTop: box.scrollTop,
          maxScroll: box.scrollHeight - box.clientHeight,
        });
        box.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
      },
      reduced ? 0 : GROW_MS,
    );
    // a rerun before it fires (the list reloading) leaves the reveal owed, so it fires once ready again
    return () => clearTimeout(timer);
  }, [section, ready, row]);
}
