import {
  capFirstPull,
  createChangeBatcher,
  createSupabaseRemote,
  createSyncEngine,
  newlyRefused,
  recordContact,
  resetFirstPull,
  settleFirstPull,
  subscribeDocs,
  subscribeNotes,
  subscribeTags,
  trackFirstPull,
  type LocalStore,
  type RowRef,
  type SyncEngine,
  type SyncRemote,
} from '@cache/core';
import { cancelKeepers } from '../../lib/draftKeeper';
import { createEpoch } from '../../lib/epoch';
import { createInflight, type Inflight } from '../../lib/inflight';
import { onAppState } from '../../native/appState';
import { isOnline, onConnectivity } from '../../native/network';
import { keyValue } from '../../native/storage';
import { deviceStore } from '../device/deviceState';
import { toastSaveFailure } from '../notes/saveToast';
import { copyRows } from './copyText';
import { flushAll } from './flushRegistry';
import { runForgetHooks } from './forgetHooks';
import { LocalError } from './localError';
import { openStore } from './openStore';

const CHANGE_DELAY = 100;
const FIRST_PULL_CAP = 10_000;
const TAG_PULL_DELAY = 1000;
/** How long a wipe waits for a server call that is still on its way before it goes ahead. */
const WIPE_WAIT_MS = 5000;

interface Instance {
  engine: SyncEngine;
  store: LocalStore;
  /** The server calls of this engine: counted so a wipe can wait for them. */
  flight: Inflight;
}

let instance: Promise<Instance> | null = null;
let wiping: Promise<void> | null = null;
const epoch = createEpoch();
let users = 0;
let unwire: (() => void) | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;

/** Every call of the remote is counted, and none starts once the copy is being forgotten. */
function counted(remote: SyncRemote, flight: Inflight): SyncRemote {
  return {
    pull: (table) => flight.track(() => remote.pull(table)),
    fetch: (table, id) => flight.track(() => remote.fetch(table, id)),
    insert: (table, row) => flight.track(() => remote.insert(table, row)),
    update: (table, id, patch, base) => flight.track(() => remote.update(table, id, patch, base)),
    remove: (table, id) => flight.track(() => remote.remove(table, id)),
    syncTags: (table, id, body) => flight.track(() => remote.syncTags(table, id, body)),
  };
}

async function open(): Promise<Instance> {
  const opened = await openStore();
  const tracked = trackFirstPull(opened, createSupabaseRemote());
  const flight = createInflight();
  // a pull that came back is a word from the server: the "synced" line and the offline limit
  const remote = counted(
    {
      ...tracked.remote,
      pull: async (table) => {
        const rows = await tracked.remote.pull(table);
        recordContact(keyValue);
        deviceStore.set({ contactAt: Date.now() });
        return rows;
      },
    },
    flight,
  );
  return { engine: createSyncEngine({ store: tracked.store, remote }), store: opened, flight };
}

async function ensure(): Promise<Instance> {
  // a store made while the old one is still being removed would be removed with it
  while (wiping) await wiping;
  // after a wipe nothing is written until the next sign-in starts sync again
  if (epoch.forgotten()) throw new LocalError(new Error('Forgotten'));
  instance ??= open().catch((e: unknown) => {
    instance = null;
    throw e;
  });
  return instance;
}

/** True from a wipe until sync starts again: there is no copy to write to. */
export const isForgotten = (): boolean => epoch.forgotten();

/** The engine every note read and write goes through. */
export async function getSyncEngine(): Promise<SyncEngine> {
  return (await ensure()).engine;
}

/**
 * Tells the owner once per op when the server refused a queued text write for good, and lets the
 * words be copied from the toast.
 */
function watchRefused({ engine, store }: Instance): () => void {
  const seen = new Set<number>();
  return engine.subscribe(() => {
    if (!engine.status().failing) {
      // nothing is refused now, so a refusal that comes back is a new one
      seen.clear();
      return;
    }
    void store.getQueue().then((queue) => {
      const fresh = newlyRefused(queue, seen);
      if (!fresh.length) return;
      const refs = new Map<string, RowRef>(fresh.map((op) => [`${op.table}:${op.id}`, op]));
      const copy = () => void copyRows(engine, [...refs.values()]).catch(() => undefined);
      toastSaveFailure('permanent', copy);
    });
  });
}

/**
 * Starts the engine and what feeds it: the network coming and going, the app coming back to the
 * front, and one realtime row at a time. Returns what stops it all.
 */
function wire(inst: Instance): () => void {
  const { engine } = inst;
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
    // going to the background may be the last the app does: what is typed goes into the queue and
    // the queue goes to the server now, since the in-memory copy does not survive a kill
    onAppState((active) => {
      if (active) void engine.syncNow();
      else void flushAll().then(() => engine.syncNow());
    }),
    watchRefused(inst),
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
 * a component that mounts twice: the work stops only if nobody restarts it. Also ends a wipe's
 * refusal of writes: this is what the next sign-in calls.
 */
export function startSync(): () => void {
  clearTimeout(stopTimer);
  epoch.start();
  users += 1;
  const mine = epoch.generation();
  void ensure().then(
    (inst) => {
      if (mine === epoch.generation() && users > 0 && !unwire) unwire = wire(inst);
    },
    () => settleFirstPull(false),
  );
  return () => {
    // a cleanup from before a wipe belongs to a run that is already over
    if (mine !== epoch.generation()) return;
    users -= 1;
    if (users > 0) return;
    stopTimer = setTimeout(() => {
      if (users > 0) return;
      unwire?.();
      unwire = undefined;
    }, 0);
  };
}

/**
 * This phone's copy goes (removed or disconnected): writes are refused until the next sign-in
 * starts sync again, what the screens held about the copy resets, the engine stops, and the store
 * is wiped once the server call it may be in the middle of has returned. A write that is already
 * on its way lands in the discarded store (M3's SQLite store must refuse writes once closed).
 */
export function forgetSync(): void {
  epoch.forget();
  users = 0;
  clearTimeout(stopTimer);
  const pending = instance;
  instance = null;
  unwire?.();
  unwire = undefined;
  resetFirstPull();
  cancelKeepers();
  runForgetHooks();
  if (!pending) return;
  const done: Promise<void> = pending
    .then(
      async ({ engine, store, flight }) => {
        engine.stop();
        flight.refuse();
        await flight.idle(WIPE_WAIT_MS);
        await store.wipe();
        store.close?.();
      },
      () => undefined,
    )
    .finally(() => {
      if (wiping === done) wiping = null;
    });
  wiping = done;
}
