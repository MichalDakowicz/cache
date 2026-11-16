import { useLayoutEffect, useState, type RefObject } from 'react';
import { anchorOf, placePopover } from './popPlacement';
import type { VaultPopState } from './vaultPopStore';

/**
 * Puts the popover beside its trigger and keeps it there when the window is resized. Returns
 * true from the frame after the first placement, so the grow has something to grow from.
 */
export function usePopPlacement(
  ref: RefObject<HTMLDivElement>,
  pop: VaultPopState,
  minHeight: number,
): boolean {
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      el.style.maxHeight = '';
      el.style.width = '';
      // a trigger may have moved since it opened; a menu's point stays where it was
      const anchor =
        !pop.atPoint && pop.trigger?.isConnected
          ? anchorOf(pop.trigger.getBoundingClientRect())
          : pop.anchor;
      const measure = () =>
        placePopover(
          anchor,
          { w: el.offsetWidth, h: Math.max(el.offsetHeight, minHeight) },
          { w: innerWidth, h: innerHeight },
          pop.atPoint,
          pop.align,
        );
      let at = measure();
      if (at.width !== undefined) {
        // narrower text wraps taller: place again with the height it really has
        el.style.width = `${at.width}px`;
        at = measure();
      }
      el.style.left = `${at.left}px`;
      el.style.top = at.top === undefined ? 'auto' : `${at.top}px`;
      el.style.bottom = at.bottom === undefined ? 'auto' : `${at.bottom}px`;
      el.style.maxHeight = at.maxHeight === undefined ? '' : `${at.maxHeight}px`;
      el.style.transformOrigin = at.origin;
    };
    place();
    window.addEventListener('resize', place);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
    };
  }, [ref, pop.anchor, pop.atPoint, pop.align, pop.trigger, minHeight]);

  return ready;
}
