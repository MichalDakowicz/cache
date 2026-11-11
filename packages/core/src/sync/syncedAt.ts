import type { LocalStore } from './localStore';

const KEY = 'lastSyncedAt';

/** When this device and the server last agreed. Only moves while nothing is waiting to be sent. */
export function createSyncedAt(store: LocalStore, now: () => Date) {
  return {
    read: async () => (await store.getMeta<string>(KEY)) ?? null,
    async mark() {
      if ((await store.getQueue()).some((o) => !o.state)) return;
      await store.setMeta(KEY, now().toISOString());
    },
  };
}
