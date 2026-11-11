import { useSyncExternalStore } from 'react';
import { reopenFor, type Held, type OpenItem } from './queuePolicy';

/** What the page has set aside, for the page session only. */
let held: Held = { dismissed: new Set(), merging: new Set() };
const listeners = new Set<() => void>();

function set(next: Held): void {
  held = next;
  listeners.forEach((l) => l());
}

const add = (from: ReadonlySet<string>, key: string): ReadonlySet<string> => new Set(from).add(key);
const drop = (from: ReadonlySet<string>, key: string): ReadonlySet<string> => {
  if (!from.has(key)) return from;
  const next = new Set(from);
  next.delete(key);
  return next;
};

export const dismiss = (key: string): void => set({ ...held, dismissed: add(held.dismissed, key) });
export const startMerging = (key: string): void =>
  set({ ...held, merging: add(held.merging, key) });
export const stopMerging = (key: string): void => {
  if (held.merging.has(key)) set({ ...held, merging: drop(held.merging, key) });
};
export function reopen(open: OpenItem | null): void {
  const dismissed = reopenFor(held.dismissed, open);
  if (dismissed !== held.dismissed) set({ ...held, dismissed });
}

export function useHeld(): Held {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => held,
  );
}
