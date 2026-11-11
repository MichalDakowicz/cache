import type { LocalStore, SyncRemote, SyncTable } from '@cache/core';

let settled = false;
let ok = false;
let release: () => void = () => undefined;
let first = new Promise<void>((resolve) => {
  release = resolve;
});

/**
 * The first pull of this page load is over: it finished (`worked`) or it did not (offline, error,
 * too slow). A later pull that works clears "failed"; a later failure never sets it, because by
 * then the copy exists.
 */
export function settleFirstPull(worked: boolean): void {
  if (worked) ok = true;
  if (settled) return;
  settled = true;
  ok = worked;
  release();
}

/** The copy was wiped: the next pull is a first pull again. */
export function resetFirstPull(): void {
  release();
  settled = false;
  ok = false;
  first = new Promise<void>((resolve) => {
    release = resolve;
  });
}

export const firstPullSettled = (): boolean => settled;
export const firstPullFailed = (): boolean => settled && !ok;
export const whenFirstPullSettled = (): Promise<void> => first;

/**
 * Wraps the store and remote so the first full pull can be told apart without asking the server
 * again: it is over once both tables are written, or as soon as one read fails.
 */
export function trackFirstPull(
  store: LocalStore,
  remote: SyncRemote,
): { store: LocalStore; remote: SyncRemote } {
  const written = new Set<SyncTable>();
  return {
    store: {
      ...store,
      replaceRows: async (table, rows) => {
        await store.replaceRows(table, rows);
        written.add(table);
        if (written.size === 2) settleFirstPull(true);
      },
    },
    remote: {
      ...remote,
      pull: async (table) => {
        try {
          return await remote.pull(table);
        } catch (e) {
          settleFirstPull(false);
          throw e;
        }
      },
    },
  };
}
