import type { LocalStore } from '@cache/core';

const isClosed = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'InvalidStateError';

type Call = (...args: unknown[]) => unknown;
const call = (store: LocalStore, name: string, args: unknown[]): unknown =>
  (store as unknown as Record<string, Call>)[name]?.(...args);

/**
 * A store that opens its database again, once, when a call finds it closed (IndexedDB closes a
 * connection when another tab upgrades the database), so the tab is not stuck until a reload.
 * Calls that meet the closed connection at the same time share one reopening. Once the store is
 * closed on purpose (a wipe) it never reopens: a late write rejects instead of making a database.
 */
export function reopeningStore(first: LocalStore, reopen: () => Promise<LocalStore>): LocalStore {
  let current = first;
  let opening: Promise<LocalStore> | null = null;
  let destroyed = false;
  const fresh = (stale: LocalStore): Promise<LocalStore> => {
    if (current !== stale) return Promise.resolve(current);
    opening ??= reopen()
      .then((next) => {
        if (destroyed) {
          next.close?.();
          throw new Error('store destroyed');
        }
        return (current = next);
      })
      .finally(() => {
        opening = null;
      });
    return opening;
  };
  const methods = Object.keys(first).map((name): [string, unknown] => [
    name,
    name === 'close'
      ? () => {
          destroyed = true;
          return current.close?.();
        }
      : async (...args: unknown[]) => {
          const used = current;
          try {
            return await call(used, name, args);
          } catch (e) {
            if (!isClosed(e) || destroyed) throw e;
            // the original error is the one that tells what went wrong if reopening fails too
            const next = await fresh(used).catch(() => {
              throw e;
            });
            return call(next, name, args);
          }
        },
  ]);
  return Object.fromEntries(methods) as unknown as LocalStore;
}
