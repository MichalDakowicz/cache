import { useEffect, useState } from 'react';
import { useCalm } from '../../ui/motion';
import type { Origin } from './noteNav';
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
  const { go, style } = useGrow(from, useCalm());

  useEffect(() => {
    if (openKey !== null) go(1);
    else if (shown) go(0, () => setShown(null));
  }, [openKey]);

  return { shown, style };
}
