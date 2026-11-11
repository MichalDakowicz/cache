import { useLayoutEffect, useRef, type RefObject } from 'react';
import { EASE, EASE_OUT } from '../notes/sheetMotion';
import { CLOSE_MS, OPEN_MS, calm } from './motion';

/**
 * Lets a sheet that gets wider for the split grow into it, and narrow back when it ends; the
 * split fades in as it widens. A sheet that opens already split just opens.
 */
export function useWiden(sheet: RefObject<HTMLElement>, wide: boolean): void {
  const was = useRef({ wide, width: 0 });
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const before = was.current;
    const to = el.offsetWidth;
    was.current = { wide, width: to };
    if (before.wide === wide || before.width === 0 || calm()) return;
    const at = (w: number) => ({ width: `${w}px`, marginLeft: `${-w / 2}px` });
    el.animate([at(before.width), at(to)], {
      duration: wide ? OPEN_MS : CLOSE_MS,
      easing: wide ? EASE : EASE_OUT,
    });
    el.querySelector('.split-view')?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: OPEN_MS,
      delay: 80,
      easing: EASE,
      fill: 'backwards',
    });
  }, [sheet, wide]);
}
