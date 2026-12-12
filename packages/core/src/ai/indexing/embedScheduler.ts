import type { ContentTable } from '../../sync/types';

export const EMBED_DELAY_MS = 10_000;

/** One timer per row: a row saved again before it fires waits again, so typing is embedded once. */
export function createEmbedScheduler(
  run: (table: ContentTable, id: string) => void,
  delayMs: number,
) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    push(table: ContentTable, id: string): void {
      const key = `${table}:${id}`;
      clearTimeout(timers.get(key));
      timers.set(
        key,
        setTimeout(() => {
          timers.delete(key);
          run(table, id);
        }, delayMs),
      );
    },
    cancel(): void {
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
}
