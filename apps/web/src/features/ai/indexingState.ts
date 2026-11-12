import { useSyncExternalStore } from 'react';

let running = false;
const listeners = new Set<() => void>();

/** True only while a catch-up loop of this browser is actually embedding. */
export const isIndexing = (): boolean => running;

export function setIndexing(next: boolean): void {
  if (running === next) return;
  running = next;
  listeners.forEach((l) => l());
}

export function subscribeIndexing(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useIndexing = (): boolean => useSyncExternalStore(subscribeIndexing, isIndexing);
