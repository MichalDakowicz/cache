import { useSyncExternalStore } from 'react';

/**
 * The change sides left out of each open conflict (see `sideKey`), for the page session: they
 * survive Undo, which brings the split back as it was.
 */
const NONE: ReadonlySet<string> = new Set();
let excluded = new Map<string, ReadonlySet<string>>();
const listeners = new Set<() => void>();

function set(next: Map<string, ReadonlySet<string>>): void {
  excluded = next;
  listeners.forEach((l) => l());
}

export const setExcluded = (key: string, picks: ReadonlySet<string>): void =>
  set(new Map(excluded).set(key, picks));

export function clearExcluded(key: string): void {
  if (!excluded.has(key)) return;
  const next = new Map(excluded);
  next.delete(key);
  set(next);
}

export function useExcluded(key: string): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => excluded.get(key) ?? NONE,
  );
}
