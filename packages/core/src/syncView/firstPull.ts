import type { LocalStore } from '../sync/localStore';
import { SYNC_TABLES } from '../sync/pull';
import type { SyncRemote } from '../sync/remote';
import type { SyncTable } from '../sync/types';

let settled = false;
let ok = false;
let slow = false;
let fetchFailures = 0;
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
  // a pull that outlived the cap and then really failed is a failure after all
  else slow = false;
  if (settled) return;
  settled = true;
  ok = worked;
  release();
}

/**
 * The first pull is still running after its time cap: lists stop waiting for it, but it has not
 * failed, so nothing says "could not load". Its outcome still lands when it comes.
 */
export function capFirstPull(): void {
  if (settled) return;
  settled = true;
  slow = true;
  ok = false;
  release();
}

/** The copy was wiped: the next pull is a first pull again. */
export function resetFirstPull(): void {
  release();
  settled = false;
  ok = false;
  slow = false;
  first = new Promise<void>((resolve) => {
    release = resolve;
  });
}

export const firstPullSettled = (): boolean => settled;
export const firstPullFailed = (): boolean => settled && !ok && !slow;
/** How many single-row reads from the server have failed; a changed count means a lookup did not get through. */
export const fetchFailureCount = (): number => fetchFailures;
export const whenFirstPullSettled = (): Promise<void> => first;

/**
 * Wraps the store and remote so the first full pull can be told apart without asking the server
 * again: it is over once every pulled table is written, or as soon as one read fails.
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
        if (written.size === SYNC_TABLES.length) settleFirstPull(true);
      },
    },
    remote: {
      ...remote,
      fetch: async (table, id) => {
        try {
          return await remote.fetch(table, id);
        } catch (e) {
          fetchFailures += 1;
          throw e;
        }
      },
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

/** What `findRow` needs to know about this page's first pull. */
export const pageFirstPull = {
  settled: firstPullSettled,
  whenSettled: whenFirstPullSettled,
  fetchFailures: fetchFailureCount,
};
