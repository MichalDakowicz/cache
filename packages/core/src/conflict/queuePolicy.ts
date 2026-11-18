import type { SyncConflict, SyncTable } from '../sync/types';

export interface OpenItem {
  table: SyncTable;
  id: string;
}

export const conflictKey = (c: OpenItem): string => `${c.table}:${c.id}`;

/**
 * The item's conflict that is still waiting for a choice. One inside its Undo window is not: the
 * item already shows the result.
 */
export function conflictFor(
  conflicts: SyncConflict[],
  merging: ReadonlySet<string>,
  item: OpenItem | null,
): SyncConflict | undefined {
  if (!item) return undefined;
  const key = conflictKey(item);
  return merging.has(key) ? undefined : conflicts.find((c) => conflictKey(c) === key);
}
