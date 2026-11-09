import { useCallback, useState } from 'react';
import type { Layout } from './Filters';

const KEY = 'cache-notes-layout';

function stored(): Layout {
  try {
    return localStorage.getItem(KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

/** Grid or list, remembered on this device only. */
export function useLayout(): [Layout, (next: Layout) => void] {
  const [layout, setLayout] = useState<Layout>(stored);
  const set = useCallback((next: Layout) => {
    setLayout(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* the choice still holds for this session */
    }
  }, []);
  return [layout, set];
}
