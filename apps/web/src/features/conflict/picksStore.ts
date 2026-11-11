import { useSyncExternalStore } from 'react';

/**
 * The change sides each open conflict has toggled away from where its boxes start (see
 * `sideKey`), for the page session: they survive Undo, which brings the split back as it was. A
 * key names its lines, so when the text changes underneath, a pick that no longer matches is
 * dropped rather than landing on another line.
 */
const NONE: ReadonlySet<string> = new Set();
let flipped = new Map<string, ReadonlySet<string>>();
const listeners = new Set<() => void>();

function set(next: Map<string, ReadonlySet<string>>): void {
  flipped = next;
  listeners.forEach((l) => l());
}

export const setFlipped = (key: string, picks: ReadonlySet<string>): void =>
  set(new Map(flipped).set(key, picks));

export function clearFlipped(key: string): void {
  if (!flipped.has(key)) return;
  const next = new Map(flipped);
  next.delete(key);
  set(next);
}

export function useFlipped(key: string): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => flipped.get(key) ?? NONE,
  );
}
