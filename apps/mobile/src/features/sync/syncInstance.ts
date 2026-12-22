import {
  cancelKeepers,
  capFirstPull,
  createChangeBatcher,
  createTagEvents,
  createSupabaseRemote,
  createSyncEngine,
  LocalError,
  recordContact,
  refreshKeyWrap,
  resetFirstPull,
  setSecretsCopyProvider,
  settleFirstPull,
  imagePipeline,
  startImages,
  subscribeDocs,
  subscribeImages,
  subscribeNotes,
  subscribeTags,
  subscribeFolders,
  subscribeWorkspaces,
  trackFirstPull,
  watchRefused,
  type LocalStore,
  type SyncEngine,
  type SyncRemote,
} from '@cache/core';
import { createEpoch } from '../../lib/epoch';
import { createInflight, type Inflight } from '../../lib/inflight';
import { onAppState } from '../../native/appState';
import { keepLive } from '../../native/keepLive';
import { isOnline, onConnectivity } from '../../native/network';
import { openImageBlobs, wipeImageBlobs } from '../../native/imageBlobs';
import { clearImageTemp } from '../../native/cacheDir';
import { keyValue } from '../../native/storage';
import { destroyStoredCopy, revokeCopyKey } from '../../native/sqliteCopy';
import { deviceStore } from '../device/deviceState';
import { startAiIndexing } from '../ai/phoneIndexing';
import { startSecretsMirror } from '../secrets/mirror';
import { dropStaleDrafts } from './staleDrafts';
import { toastSaveFailure } from '../notes/saveToast';
import { copyRows } from './copyText';
import { flushAll } from './flushRegistry';
import { wipeImagesAfter } from './imageWipe';
import { runForgetHooks } from './forgetHooks';
import { markCopyRemoved, openStore } from './openStore';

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

// the wrapped key kept in the copy lets the lock screen check the password with no server; a copy
// that is gone (wiped, or not opened yet after a wipe) gives nothing to read or write
setSecretsCopyProvider(
  async () => {
    try {
      return (await ensure()).store;
    } catch {
      return null;
    }
  },
  () => !isOnline(),
);

/** True from a wipe until sync starts again: there is no copy to write to. */
export const isForgotten = (): boolean => epoch.forgotten();

/** True while the sync run it was asked in is still on: late image work checks it and lets go. */
export function sessionGuard(): () => boolean {
  const mine = epoch.generation();
  return () => !epoch.forgotten() && epoch.generation() === mine;
}

/** The engine every note read and write goes through. */
export async function getSyncEngine(): Promise<SyncEngine> {
  return (await ensure()).engine;
}

/** Tells the owner once per refused op, and lets the words be copied from the toast. */
function watchRefusals(inst: Instance): () => void {
  return watchRefused(inst, (rows) => {
    const copy = () => void copyRows(inst.engine, rows).catch(() => undefined);
    toastSaveFailure('permanent', copy);
  });
}

/**
 * Starts the engine and what feeds it: the network coming and going, the app coming back to the
 * front, and one realtime row at a time. Returns what stops it all.
 */
function wire(inst: Instance): () => void {
  const { engine } = inst;
  const changes = createChangeBatcher(
    (table, change) => {
      void engine.applyChange(table, change).catch(() => undefined);
    },
    CHANGE_DELAY,
    () => void engine.pull().catch(() => undefined),
  );
  // a tag put on or taken off a note has that one row read again; only a rename or delete pulls
  const tags = createTagEvents(
    (table, change) => changes.push(table, change),
    () => void engine.pull().catch(() => undefined),
    TAG_PULL_DELAY,
  );

  engine.setOffline(!isOnline());
  engine.start();
  // the wrapped key follows a password change made elsewhere; a copy made after a wipe gets it here
  void refreshKeyWrap();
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
    watchRefusals(inst),
    dropStaleDrafts(engine),
    startSecretsMirror(),
    startAiIndexing(engine),
    startImages(engine, async () => openImageBlobs()),
  ];
  // no live updates (a subscribe that throws): the pull on return and the retry still keep the copy fresh
  stops.push(
    keepLive(() => subscribeNotes((change) => changes.push('notes', change))),
    keepLive(() => subscribeDocs((change) => changes.push('docs', change))),
    keepLive(() => subscribeWorkspaces((change) => changes.push('workspaces', change))),
    keepLive(() => subscribeFolders((change) => changes.push('folders', change))),
    keepLive(() => subscribeImages((change) => changes.push('images', change))),
    keepLive(() => subscribeTags(tags.handle)),
  );
  return () => {
    engine.stop();
    changes.cancel();
    tags.cancel();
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
 * is wiped once the server call it may be in the middle of has returned. The store itself refuses
 * writes from the moment its wipe starts, and its file and key are removed even when the copy was
 * never opened in this run (or lives in memory). The key is made useless at once, so an app killed
 * before the removal finishes leaves nothing readable.
 */
export function forgetSync(): void {
  epoch.forget();
  users = 0;
  clearTimeout(stopTimer);
  revokeCopyKey();
  // read before the stop: its jobs still running are waited for before the files go
  const pipe = imagePipeline();
  const pending = instance;
  instance = null;
  unwire?.();
  unwire = undefined;
  resetFirstPull();
  cancelKeepers();
  runForgetHooks();
  wipeImageBlobs();
  clearImageTemp();
  const done: Promise<void> = (pending ?? Promise.resolve(null))
    .then(
      async (inst) => {
        if (!inst) return;
        inst.engine.stop();
        inst.flight.refuse();
        await inst.flight.idle(WIPE_WAIT_MS);
        await inst.store.wipe();
        inst.store.close?.();
      },
      () => undefined,
    )
    .catch(() => undefined)
    // image work that was mid-write when the pipeline stopped may have left a file
    .then(() => wipeImagesAfter(pipe))
    .then(destroyStoredCopy)
    .then(markCopyRemoved)
    .catch(() => undefined)
    .finally(() => {
      if (wiping === done) wiping = null;
    });
  wiping = done;
}
