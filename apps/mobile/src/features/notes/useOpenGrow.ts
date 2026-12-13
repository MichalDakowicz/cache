import { useEffect, useState } from 'react';
import { useCalm } from '../../ui/motion';
import type { Origin } from './noteNav';
import { useGrow } from './useGrow';

/**
 * What an open note or doc is shown with: the last thing opened stays while the screen shrinks
 * away (whatever happens to its row), and `style` is the grow from its card.
 */
export function useOpenGrow<T>(current: T | null, open: boolean, from: Origin | null) {
  const [shown, setShown] = useState<T | null>(null);
  if (current && current !== shown) setShown(current);
  const { go, style } = useGrow(from, useCalm());

  useEffect(() => {
    if (open) go(1);
    else if (shown) go(0, () => setShown(null));
  }, [open]);

  return { shown, style };
}
