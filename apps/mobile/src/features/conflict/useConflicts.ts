import { useSyncExternalStore } from 'react';
import type { SyncConflict } from '@cache/core';
import { conflictList } from './conflictEngine';

/** The parked conflicts, oldest first, kept current. */
export function useConflicts(): SyncConflict[] {
  return useSyncExternalStore(conflictList.subscribe, conflictList.get);
}
