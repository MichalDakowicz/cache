import type { SyncTable } from '@cache/core';
import { useMerging } from './conflictState';
import { conflictFor } from './queuePolicy';
import { useConflicts } from './useConflicts';

/** Whether this note or doc has a conflict waiting for a choice (its card shows the mark). */
export function useConflicted(table: SyncTable, id: string): boolean {
  return !!conflictFor(useConflicts(), useMerging(), { table, id });
}
