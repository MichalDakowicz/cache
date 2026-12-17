import { newlyRefused } from '../syncView/parked';
import type { SyncEngine } from './engineTypes';
import type { LocalStore } from './localStore';
import { isContentTable, type RowRef } from './types';

/**
 * Tells once per op when the server refused a queued text write for good: `onRefused` gets the
 * rows (one entry per row) so the app can say so and offer their words. Returns what stops it.
 */
export function watchRefused(
  { engine, store }: { engine: SyncEngine; store: LocalStore },
  onRefused: (rows: RowRef[]) => void,
): () => void {
  const seen = new Set<number>();
  return engine.subscribe(() => {
    if (!engine.status().failing) {
      // nothing is refused now, so a refusal that comes back is a new one
      seen.clear();
      return;
    }
    void store.getQueue().then((queue) => {
      const fresh = newlyRefused(queue, seen);
      if (!fresh.length) return;
      const rows = new Map<string, RowRef>();
      for (const { table, id } of fresh) {
        if (isContentTable(table)) rows.set(`${table}:${id}`, { table, id });
      }
      onRefused([...rows.values()]);
    });
  });
}
