import {
  createMemoryStore,
  createSupabaseRemote,
  createSyncEngine,
  deleteIdbStore,
  openIdbStore,
  subscribeDocs,
  subscribeNotes,
} from '@cache/core';
import type { LocalStore, SyncEngine } from '@cache/core';
import { toastSaveFailure } from '../notes/saveToast';
import { settleFirstPull, trackFirstPull } from './firstPull';
import { newlyRefused } from './parked';

const SERVER_KEY = 'cache-server';
const CHANNEL = 'cache-sync';
const PULL_DELAY = 250;
const FIRST_PULL_CAP = 10_000;

interface Instance {
  engine: SyncEngine;
  store: LocalStore;
  channel: BroadcastChannel | null;
}

let instance: Promise<Instance> | null = null;
let users = 0;
let wiring = false;
let unwire: (() => void) | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;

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
  if (known !== undefined && known !== server) await store.wipe();
  if (known !== server) await store.setMeta('server', server);
}

function openChannel(): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

async function create(): Promise<Instance> {
  let opened: LocalStore;
  try {
    opened = await openIdbStore();
  } catch {
    opened = createMemoryStore();
  }
  await guardServer(opened).catch(() => undefined);
  const { store, remote } = trackFirstPull(opened, createSupabaseRemote());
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

function ensure(): Promise<Instance> {
  instance ??= create().catch((e: unknown) => {
    instance = null;
    throw e;
  });
  return instance;
}

/** Tells the owner once per op when the server refused a queued write for good. */
function watchRefused({ engine, store }: Instance): () => void {
  const seen = new Set<number>();
  return engine.subscribe(() => {
    if (!engine.status().failing) return;
    void store.getQueue().then((queue) => {
      if (newlyRefused(queue, seen).length) toastSaveFailure('permanent');
    });
  });
}

function wire(inst: Instance): () => void {
  const { engine } = inst;
  const onLine = () => {
    engine.setOffline(!navigator.onLine);
    if (!navigator.onLine) settleFirstPull(false);
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') void engine.syncNow();
  };
  let pullTimer: ReturnType<typeof setTimeout> | undefined;
  const pullSoon = () => {
    clearTimeout(pullTimer);
    pullTimer = setTimeout(() => void engine.pull(), PULL_DELAY);
  };

  onLine();
  engine.start();
  const capTimer = setTimeout(() => settleFirstPull(false), FIRST_PULL_CAP);
  window.addEventListener('online', onLine);
  window.addEventListener('offline', onLine);
  document.addEventListener('visibilitychange', onVisible);
  const stops = [watchRefused(inst)];
  try {
    stops.push(subscribeNotes(pullSoon), subscribeDocs(pullSoon));
  } catch {
    // no live updates; the pull on return and the retry still keep the copy fresh
  }
  return () => {
    engine.stop();
    clearTimeout(pullTimer);
    clearTimeout(capTimer);
    window.removeEventListener('online', onLine);
    window.removeEventListener('offline', onLine);
    document.removeEventListener('visibilitychange', onVisible);
    stops.forEach((stop) => stop());
  };
}

/**
 * Starts syncing for this page: one engine, one pair of realtime subscriptions. Safe to call from
 * a component that mounts twice (React StrictMode): the work stops only if nobody restarts it.
 */
export function startSync(): () => void {
  clearTimeout(stopTimer);
  users += 1;
  if (!wiring) {
    wiring = true;
    ensure().then(
      (inst) => {
        if (users === 0 || unwire) return;
        unwire = wire(inst);
      },
      () => settleFirstPull(false),
    );
  }
  return () => {
    users -= 1;
    if (users > 0) return;
    stopTimer = setTimeout(() => {
      if (users > 0) return;
      unwire?.();
      unwire = undefined;
      wiring = false;
    }, 0);
  };
}

/** The engine every note and doc read and write goes through. */
export async function getSyncEngine(): Promise<SyncEngine> {
  return (await ensure()).engine;
}

/** Forgets this device's copy of notes and docs (sign-out of the device); never throws or hangs. */
export async function wipeLocalCopy(): Promise<void> {
  const pending = instance;
  instance = null;
  unwire?.();
  unwire = undefined;
  wiring = false;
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
