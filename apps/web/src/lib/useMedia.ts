import { useCallback, useSyncExternalStore } from 'react';
import { breakpoints } from '@cache/tokens';

const query = (px: number) => `(max-width: ${px}px)`;
const canMatch = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function';

/** True while the viewport is at most `px` wide. Same numbers as the `styles.narrow*.css` queries. */
export function useMaxWidth(px: number): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!canMatch()) return () => {};
      const list = window.matchMedia(query(px));
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    [px],
  );
  return useSyncExternalStore(
    subscribe,
    () => canMatch() && window.matchMedia(query(px)).matches,
    () => false,
  );
}

export const usePhone = () => useMaxWidth(breakpoints.phone);
export const useCompact = () => useMaxWidth(breakpoints.compact);
