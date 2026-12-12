import type { ContentTable } from '../../sync/types';

/** More rows than this due at once is a bulk change: the catch-up loop does it better. */
export const MAX_QUEUED = 3;

/**
 * The one line every per-row embed goes through, so the server never sees two at once from this
 * tab. A burst past MAX_QUEUED is dropped from the queue and handed to `overflow`.
 */
export function createEmbedQueue(
  run: (table: ContentTable, id: string) => Promise<unknown>,
  overflow: () => void,
) {
  const queue: [ContentTable, string][] = [];
  let busy = false;

  async function drain(): Promise<void> {
    if (busy) return;
    busy = true;
    for (let next = queue.shift(); next; next = queue.shift()) {
      await run(next[0], next[1]).catch(() => undefined);
    }
    busy = false;
  }

  return {
    add(table: ContentTable, id: string): void {
      queue.push([table, id]);
      if (queue.length > MAX_QUEUED) {
        queue.length = 0;
        overflow();
        return;
      }
      void drain();
    },
    clear(): void {
      queue.length = 0;
    },
  };
}
