import {
  capFirstPull,
  createChangeBatcher,
  createSupabaseRemote,
  createSyncEngine,
  recordContact,
  resetFirstPull,
  settleFirstPull,
  subscribeDocs,
  subscribeNotes,
  subscribeTags,
  trackFirstPull,
  type LocalStore,
  type SyncEngine,
  type SyncRemote,
} from '@cache/core';
import { isOnline, onConnectivity } from '../../native/network';
import { onAppState } from '../../native/appState';
import { keyValue } from '../../native/storage';
import { deviceStore } from '../device/deviceState';
import { openStore } from './openStore';

const CHANGE_DELAY = 100;
const FIRST_PULL_CAP = 10_000;
const TAG_PULL_DELAY = 1000;

interface Instance {
  engine: SyncEngine;
  store: LocalStore;
}

let instance: Promise<Instance> | null = null;
let users = 0;
let unwire: (() => void) | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;

async function open(): Promise<Instance> {
  const opened = await openStore();
  const tracked = trackFirstPull(opened, createSupabaseRemote());
  // a pull that came back is a word from the server: the "synced" line and the offline limit
  const remote: SyncRemote = {
    ...tracked.remote,
    pull: async (table) => {
      const rows = await tracked.remote.pull(table);
      recordContact(keyValue);
      deviceStore.set({ contactAt: Date.now() });
      return rows;
    },
  };
  return { engine: createSyncEngine({ store: tracked.store, remote }), store: opened };
}

function ensure(): Promise<Instance> {
  instance ??= open().catch((e: unknown) => {
    instance = null;
    throw e;
  });
  return instance;
}

/** The engine every note read and write goes through. */
export async function getSyncEngine(): Promise<SyncEngine> {
  return (await ensure()).engine;
}

/**
 * Starts the engine and what feeds it: the network coming and going, the app coming back to the
 * front, and one realtime row at a time. Returns what stops it all.
 */
function wire({ engine }: Instance): () => void {
  const changes = createChangeBatcher((table, change) => {
    void engine.applyChange(table, change).catch(() => undefined);
  }, CHANGE_DELAY);
  let tagTimer: ReturnType<typeof setTimeout> | undefined;
  const pullSoon = () => {
    clearTimeout(tagTimer);
    tagTimer = setTimeout(() => void engine.pull().catch(() => undefined), TAG_PULL_DELAY);
  };

  engine.setOffline(!isOnline());
  engine.start();
  const capTimer = setTimeout(capFirstPull, FIRST_PULL_CAP);
  const stops = [
    onConnectivity((online) => {
      engine.setOffline(!online);
      if (!online) settleFirstPull(false);
    }),
    onAppState((active) => active && void engine.syncNow()),
  ];
  try {
    stops.push(
      subscribeNotes((change) => changes.push('notes', change)),
      subscribeDocs((change) => changes.push('docs', change)),
      subscribeTags(pullSoon),
    );
  } catch {
    // no live updates: the pull on return and the retry still keep the copy fresh
  }
  return () => {
    engine.stop();
    changes.cancel();
    clearTimeout(tagTimer);
    clearTimeout(capTimer);
    stops.forEach((stop) => stop());
  };
}

/**
 * Starts syncing for this app run: one engine, one set of realtime subscriptions. Safe to call from
 * a component that mounts twice: the work stops only if nobody restarts it.
 */
export function startSync(): () => void {
  clearTimeout(stopTimer);
  users += 1;
  void ensure().then(
    (inst) => {
      if (users > 0 && !unwire) unwire = wire(inst);
    },
    () => settleFirstPull(false),
  );
  return () => {
    users -= 1;
    if (users > 0) return;
    stopTimer = setTimeout(() => {
      if (users > 0) return;
      unwire?.();
      unwire = undefined;
    }, 0);
  };
}

/** This phone's copy goes (removed or disconnected): sync stops and the next start begins empty. */
export function forgetSync(): void {
  const pending = instance;
  instance = null;
  unwire?.();
  unwire = undefined;
  resetFirstPull();
  void pending?.then(
    async ({ engine, store }) => {
      engine.stop();
      await store.wipe();
      store.close?.();
    },
    () => undefined,
  );
}
