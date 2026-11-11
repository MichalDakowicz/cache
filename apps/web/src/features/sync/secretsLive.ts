import { subscribeSecrets, type SecretsTable } from '@cache/core';

export const SECRETS_DELAY = 250;

/**
 * Collects the tables that changed in a burst and reports them once it is over, so a write that
 * touches several rows reads the lists once.
 */
export function createTableDebounce(
  report: (tables: ReadonlySet<SecretsTable>) => void,
  delay: number,
) {
  const waiting = new Set<SecretsTable>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    push(table: SecretsTable): void {
      waiting.add(table);
      clearTimeout(timer);
      timer = setTimeout(() => {
        const tables = new Set(waiting);
        waiting.clear();
        report(tables);
      }, delay);
    },
    cancel(): void {
      clearTimeout(timer);
      waiting.clear();
    },
  };
}

/** True when any of the wanted tables is among the ones that changed. */
export const touchesAny = (
  tables: ReadonlySet<SecretsTable>,
  wanted: readonly SecretsTable[],
): boolean => wanted.some((table) => tables.has(table));

type Listener = (tables: ReadonlySet<SecretsTable>) => void;
const listeners = new Set<Listener>();
let feed: { stop: () => void; debounce: ReturnType<typeof createTableDebounce> } | undefined;

function start(): void {
  const debounce = createTableDebounce(
    (tables) => listeners.forEach((l) => l(tables)),
    SECRETS_DELAY,
  );
  try {
    feed = { stop: subscribeSecrets((table) => debounce.push(table)), debounce };
  } catch {
    // no live feed: lists still reload after the screen's own writes
  }
}

/**
 * Runs fn, quietly, when vault or env rows change on the server (this device's own writes
 * included). One realtime channel serves every listener and exists while there is one. Only the
 * table names arrive; the rows are read again through the open session.
 */
export function onSecretsChanged(fn: Listener): () => void {
  listeners.add(fn);
  if (!feed) start();
  return () => {
    listeners.delete(fn);
    if (listeners.size > 0) return;
    feed?.debounce.cancel();
    feed?.stop();
    feed = undefined;
  };
}
