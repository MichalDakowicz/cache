import type { LocalStore } from './localStore';

const KEY = 'lastSyncedAt';
const PULLED_KEY = 'pulledOnce';

/** When this device and the server last agreed. Only moves while nothing is waiting to be sent. */
export function createSyncedAt(store: LocalStore, now: () => Date) {
  return {
    read: async () => (await store.getMeta<string>(KEY)) ?? null,
    /** Lives in the store's meta, so a wiped or fresh store starts without it. */
    pulled: async () => (await store.getMeta<boolean>(PULLED_KEY)) === true,
    markPulled: () => store.setMeta(PULLED_KEY, true),
    async mark() {
      if ((await store.getQueue()).some((o) => !o.state)) return;
      await store.setMeta(KEY, now().toISOString());
    },
  };
}
