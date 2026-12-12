import {
  createMemoryStore,
  createSupabaseRemote,
  createSyncEngine,
  deleteIdbStore,
  openIdbStore,
  recordContact,
  type LocalStore,
  type SyncEngine,
  type SyncRemote,
  trackFirstPull,
} from '@cache/core';
import { resetWorkspaceMemory } from '../workspaces/workspaceMemory';
import { resetWorkspaceSnapshot } from '../workspaces/workspaceSnapshot';
import { announcePulled } from './pulled';
import { reopeningStore } from './reopeningStore';

const SERVER_KEY = 'cache-server';
const CHANNEL = 'cache-sync';

export interface Instance {
  engine: SyncEngine;
  store: LocalStore;
  channel: BroadcastChannel | null;
}

let durable = true;

/** False while the copy lives in memory only (IndexedDB unavailable): a reload loses what is queued. */
export const isLocalCopyDurable = (): boolean => durable;

function currentServer(): string | null {
  try {
    return localStorage.getItem(SERVER_KEY);
  } catch {
    return null;
  }
}

/** A copy that came from another server must not show here, nor be pushed to this one. */
async function guardServer(store: LocalStore): Promise<void> {
  const server = currentServer();
  if (server === null) return;
  const known = await store.getMeta<string>('server');
  if (known !== undefined && known !== server) {
    await store.wipe();
    resetWorkspaceMemory();
    resetWorkspaceSnapshot();
  }
  if (known !== server) await store.setMeta('server', server);
}

function openChannel(): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

export async function openInstance(): Promise<Instance> {
  let opened: LocalStore;
  try {
    opened = reopeningStore(await openIdbStore(), () => openIdbStore());
    durable = true;
  } catch {
    opened = createMemoryStore();
    durable = false;
  }
  await guardServer(opened).catch(() => undefined);
  const tracked = trackFirstPull(opened, createSupabaseRemote());
  const store = tracked.store;
  // a pull that came back is a word from the server, which resets the offline limit
  const remote: SyncRemote = {
    ...tracked.remote,
    pull: async (table) => {
      const pulled = await tracked.remote.pull(table);
      recordContact(localStorage);
      announcePulled();
      return pulled;
    },
  };
  const channel = openChannel();
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  const engine = createSyncEngine({
    store,
    remote,
    ...(locks
      ? {
          lock: <T>(fn: () => Promise<T>): Promise<T> =>
            locks.request('cache-sync', fn) as Promise<T>,
        }
      : {}),
    ...(channel
      ? {
          broadcast: {
            post: () => channel.postMessage(1),
            listen: (fn: () => void) => {
              channel.addEventListener('message', fn);
              return () => channel.removeEventListener('message', fn);
            },
          },
        }
      : {}),
  });
  return { engine, store: opened, channel };
}

/** Empties and closes an instance, then removes the database; never throws or hangs. */
export async function destroyInstance(pending: Promise<Instance> | null): Promise<void> {
  if (pending) {
    try {
      const { engine, store, channel } = await pending;
      engine.stop();
      await store.wipe();
      store.close?.();
      channel?.close();
    } catch {
      // the database is removed below either way
    }
  }
  try {
    await deleteIdbStore();
  } catch {
    // blocked by another tab: it closes its connection on its own, the copy is already empty
  }
}
