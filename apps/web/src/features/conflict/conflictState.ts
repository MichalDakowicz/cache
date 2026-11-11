import { useSyncExternalStore } from 'react';

/** Conflicts whose "Keep both changes" or "Keep selected" is inside its Undo window. */
let merging: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function set(next: ReadonlySet<string>): void {
  merging = next;
  listeners.forEach((l) => l());
}

export const startMerging = (key: string): void => set(new Set(merging).add(key));
export function stopMerging(key: string): void {
  if (!merging.has(key)) return;
  const next = new Set(merging);
  next.delete(key);
  set(next);
}

export function useMerging(): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => merging,
  );
}
