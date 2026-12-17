import { useLayoutEffect, useRef, useState } from 'react';
import { growStep } from '../../lib/growStep';
import { useCalm } from '../../ui/motion';
import { setCovering, type Origin } from './noteNav';
import { useGrow } from './useGrow';

/**
 * What an open note or doc is shown with: the last thing opened stays while the screen shrinks
 * away (whatever happens to its row), and `style` is the grow from its card. `openKey` names what
 * is open (null when nothing is): a new one grows again, even straight from another.
 */
export function useOpenGrow<T>(
  current: T | null,
  openKey: string | number | null,
  from: Origin | null,
) {
  const [shown, setShown] = useState<T | null>(null);
  if (current && current !== shown) setShown(current);
  const { go, restart, style } = useGrow(from, useCalm());
  const grown = useRef<string | number | null>(null);

  // before paint, so a replacing surface never shows a frame at full size
  useLayoutEffect(() => {
    const step = growStep(grown.current, openKey, current !== null);
    if (step === 'stay') return;
    // the screens underneath show again while it grows or shrinks
    setCovering(false);
    if (step === 'close') {
      grown.current = null;
      if (shown) go(0, () => setShown(null));
    } else {
      if (step === 'regrow') restart();
      grown.current = openKey;
      go(1, () => setCovering(true));
    }
  }, [openKey, current !== null]);

  return { shown, style };
}
