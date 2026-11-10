import { useEffect, type RefObject } from 'react';

export interface ScrollInset {
  top: number;
  bottom: number;
}

interface Parts {
  scroller: RefObject<HTMLDivElement>;
  rail: RefObject<HTMLDivElement>;
  thumb: RefObject<HTMLDivElement>;
}

/**
 * Overlay thumb for one scroller: no track, no layout shift. Shows while scrolling or when the
 * cursor is on the rail, widens on hover, can be dragged, and a click above or below pages.
 */
export function useOverlayScroll({ scroller, rail, thumb }: Parts, inset: ScrollInset): void {
  useEffect(() => {
    const sc = scroller.current;
    const rl = rail.current;
    const th = thumb.current;
    if (!sc || !rl || !th) return;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let drag: { y: number; start: number } | null = null;

    const place = () => {
      const ratio = sc.clientHeight / sc.scrollHeight;
      rl.hidden = ratio >= 1;
      if (rl.hidden) return;
      rl.style.top = `${sc.offsetTop + inset.top}px`;
      rl.style.height = `${sc.clientHeight - inset.top - inset.bottom}px`;
      const room = rl.clientHeight;
      const size = Math.max(32, room * ratio);
      const max = sc.scrollHeight - sc.clientHeight;
      th.style.height = `${size}px`;
      th.style.transform = `translateY(${(sc.scrollTop / max) * (room - size)}px)`;
    };
    const wake = () => {
      place();
      rl.classList.add('on');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        if (!drag && !rl.matches(':hover')) rl.classList.remove('on');
      }, 900);
    };
    const hold = () => {
      place();
      rl.classList.add('on');
      clearTimeout(hideTimer);
    };
    const onThumbDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      drag = { y: e.clientY, start: sc.scrollTop };
      th.setPointerCapture(e.pointerId);
      rl.classList.add('drag');
    };
    const onThumbMove = (e: PointerEvent) => {
      if (!drag) return;
      const room = rl.clientHeight - th.offsetHeight;
      sc.scrollTop =
        drag.start + ((e.clientY - drag.y) * (sc.scrollHeight - sc.clientHeight)) / room;
    };
    const onThumbUp = () => {
      drag = null;
      rl.classList.remove('drag');
      wake();
    };
    const onRailDown = (e: PointerEvent) => {
      if (e.target !== rl) return;
      const t = th.getBoundingClientRect();
      sc.scrollBy({ top: (e.clientY < t.top ? -0.9 : 0.9) * sc.clientHeight, behavior: 'smooth' });
    };

    sc.addEventListener('scroll', wake, { passive: true });
    rl.addEventListener('pointerenter', hold);
    rl.addEventListener('pointerleave', wake);
    rl.addEventListener('pointerdown', onRailDown);
    th.addEventListener('pointerdown', onThumbDown);
    th.addEventListener('pointermove', onThumbMove);
    th.addEventListener('pointerup', onThumbUp);
    const resize = new ResizeObserver(place);
    resize.observe(sc);
    const content = new MutationObserver(place);
    content.observe(sc, { childList: true, subtree: true });
    place();

    return () => {
      clearTimeout(hideTimer);
      resize.disconnect();
      content.disconnect();
      sc.removeEventListener('scroll', wake);
      rl.removeEventListener('pointerenter', hold);
      rl.removeEventListener('pointerleave', wake);
      rl.removeEventListener('pointerdown', onRailDown);
      th.removeEventListener('pointerdown', onThumbDown);
      th.removeEventListener('pointermove', onThumbMove);
      th.removeEventListener('pointerup', onThumbUp);
    };
  }, [scroller, rail, thumb, inset.top, inset.bottom]);
}
