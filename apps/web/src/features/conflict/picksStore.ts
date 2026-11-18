import { useSyncExternalStore } from 'react';
import { createPicks } from '@cache/core';

/** The change sides each open conflict has toggled away from where its boxes start (see `sideKey`). */
const picks = createPicks();

export const setFlipped = picks.set;
export const clearFlipped = picks.clear;

export function useFlipped(key: string): ReadonlySet<string> {
  return useSyncExternalStore(picks.subscribe, () => picks.get(key));
}
