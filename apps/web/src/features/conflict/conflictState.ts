import { useSyncExternalStore } from 'react';
import { createMerging } from '@cache/core';

/** Conflicts whose "Keep both changes" or "Keep selected" is inside its Undo window. */
const merging = createMerging();

export const startMerging = merging.start;
export const stopMerging = merging.stop;

export function useMerging(): ReadonlySet<string> {
  return useSyncExternalStore(merging.subscribe, merging.get);
}
