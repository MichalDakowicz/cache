import { useLayoutEffect, useRef, type RefObject } from 'react';
import { EASE, EASE_OUT, seenBox, type Box } from '../notes/sheetMotion';
import { DOC_GROW_MS, DOC_SHRINK_MS, growFrames, shrinkFrames } from './docMotion';

export interface DocMotion {
  id: string | null;
  /** The card or row the doc grows from; null when it did not come from one. */
  from: Box | null;
  closing: boolean;
  /** The doc has shrunk away and can be taken off the page. */
  onDone: () => void;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The doc page opens out of the card that opened it and closes back onto it. Only a transform and
 * opacity move: the page is laid out and usable from the first frame. With reduced motion nothing moves.
 */
export function useDocMotion(root: RefObject<HTMLElement>, motion: DocMotion | undefined): void {
  const closed = useRef(false);
  const latest = useRef(motion);
  latest.current = motion;

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !motion || calm()) return;
    el.animate(growFrames(motion.from, el.getBoundingClientRect()), { duration: DOC_GROW_MS, easing: EASE });
    // opens once; closing is the other effect
  }, []);

  useLayoutEffect(() => {
    const m = latest.current;
    if (!m?.closing || closed.current) return;
    closed.current = true;
    const el = root.current;
    if (!el || calm()) return m.onDone();
    // lift the page out of the flow where it is, so the grid underneath can lay out and be aimed at
    const r = el.getBoundingClientRect();
    el.classList.add('leaving');
    Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px` });
    const card = document.querySelector<HTMLElement>(`[data-doc-id="${m.id}"]`);
    // hidden at once; the grid places its cards in its own layout effect, which runs after this
    // one, so the card is measured a frame later, where it really is
    if (card) card.style.visibility = 'hidden';
    const finish = () => {
      if (card) card.style.visibility = '';
      m.onDone();
    };
    requestAnimationFrame(() => {
      const target = seenBox(card);
      if (card && !target) card.style.visibility = '';
      const animation = el.animate(shrinkFrames(target, r), {
        duration: DOC_SHRINK_MS,
        easing: EASE_OUT,
        fill: 'forwards',
      });
      void animation.finished.then(finish, finish);
    });
  }, [motion?.closing]);
}
