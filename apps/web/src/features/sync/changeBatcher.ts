import type { RemoteChange, SyncTable } from '@cache/core';

/**
 * Realtime can send several events for one row in a burst; the row is read once, for the last
 * thing that happened to it.
 */
export function createChangeBatcher(
  apply: (table: SyncTable, change: RemoteChange) => void,
  delay: number,
) {
  const waiting = new Map<string, { table: SyncTable; change: RemoteChange }>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    timer = undefined;
    const batch = [...waiting.values()];
    waiting.clear();
    batch.forEach(({ table, change }) => apply(table, change));
  };

  return {
    push(table: SyncTable, change: RemoteChange): void {
      waiting.set(`${table}:${change.id}`, { table, change });
      timer ??= setTimeout(flush, delay);
    },
    cancel(): void {
      clearTimeout(timer);
      timer = undefined;
      waiting.clear();
    },
  };
}
