import { useSyncExternalStore } from 'react';
import type { SyncConflict } from '@cache/core';
import { getConflicts, subscribeConflicts } from './conflictList';

/** The parked conflicts, kept current. */
export function useConflicts(): SyncConflict[] {
  return useSyncExternalStore(subscribeConflicts, getConflicts);
}
