import type { RemoteChange } from '../sync/applyChange';
import type { SyncTable } from '../sync/types';

/** Past this many changes in one flush, reading each row is slower than one full pull. */
const MANY = 50;
/** An import arrives as many flushes; one pull follows when they stop. */
const PULL_DELAY = 1000;

/**
 * Realtime can send several events for one row in a burst; the row is read once, for the last
 * thing that happened to it.
 */
export function createChangeBatcher(
  apply: (table: SyncTable, change: RemoteChange) => void,
  delay: number,
  onMany: () => void = () => undefined,
) {
  const waiting = new Map<string, { table: SyncTable; change: RemoteChange }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pullTimer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    timer = undefined;
    const batch = [...waiting.values()];
    waiting.clear();
    if (batch.length > MANY) {
      clearTimeout(pullTimer);
      pullTimer = setTimeout(onMany, PULL_DELAY);
      return;
    }
    batch.forEach(({ table, change }) => apply(table, change));
  };

  return {
    push(table: SyncTable, change: RemoteChange): void {
      waiting.set(`${table}:${change.id}`, { table, change });
      timer ??= setTimeout(flush, delay);
    },
    cancel(): void {
      clearTimeout(timer);
      clearTimeout(pullTimer);
      timer = undefined;
      pullTimer = undefined;
      waiting.clear();
    },
  };
}
