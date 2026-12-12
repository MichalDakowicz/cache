import {
  LocalError,
  forgetVectors,
  setOwnCopyProvider,
  setSecretsCopyProvider,
  type SyncEngine,
  resetFirstPull,
  settleFirstPull,
} from '@cache/core';
import { resetWorkspaceMemory } from '../workspaces/workspaceMemory';
import { resetWorkspaceSnapshot } from '../workspaces/workspaceSnapshot';
import { guardedCopy, vectorsGuard } from './guardedCopy';
import { destroyInstance, openInstance, type Instance } from './localCopy';
import { wire } from './syncWiring';

export { isLocalCopyDurable } from './localCopy';

let instance: Promise<Instance> | null = null;
let users = 0;
let starting = false;
let epoch = 0;
let unwire: (() => void) | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
let wiping: Promise<void> | null = null;
let gone = false;
let paused = false;
const listeners = new Set<() => void>();
const resumed = new Set<() => void>();

function setGone(value: boolean): void {
  if (gone === value) return;
  gone = value;
  listeners.forEach((l) => l());
}

/** True from a wipe until sync starts again: there is no copy to show, whatever a list read before. */
export const isLocalCopyGone = (): boolean => gone;

export function subscribeLocalCopy(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Runs after a sign-in that follows a wipe, once sync is wired again. Returns what removes it. */
export function onSyncResumed(fn: () => void): () => void {
  resumed.add(fn);
  return () => {
    resumed.delete(fn);
  };
}

async function ensure(): Promise<Instance> {
  // a store made while the old one is still being removed would be removed with it
  while (wiping) await wiping;
  // a signed-out device leaves no new store behind; writers keep their text in memory
  if (gone) throw new LocalError(new Error('local copy wiped'));
  instance ??= openInstance().catch((e: unknown) => {
    instance = null;
    throw e;
  });
  return instance;
}

// the encrypted vault and env rows live in the same copy, so a wipe takes them too; nothing is
// kept for a copy that is gone
setSecretsCopyProvider(async () => {
  try {
    const mine = epoch;
    const { store } = await ensure();
    // a write that outlives its wipe is dropped, whatever it was waiting on
    return guardedCopy(store, () => mine === epoch && !gone);
  } catch {
    return null;
  }
});

// the vectors for offline meaning search live in the same copy, so they go with it
const guardVectors = vectorsGuard();
setOwnCopyProvider(async () => {
  try {
    const mine = epoch;
    const { store, engine } = await ensure();
    return {
      store: guardVectors(store, mine, () => mine === epoch && !gone),
      rows: (table) => engine.rows(table),
    };
  } catch {
    return null;
  }
});

function wireIfWanted(): void {
  if (users === 0 || unwire || starting || paused) return;
  starting = true;
  const mine = epoch;
  ensure().then(
    (inst) => {
      starting = false;
      if (users === 0 || unwire || mine !== epoch || paused) return;
      unwire = wire(inst);
    },
    () => {
      starting = false;
      settleFirstPull(false);
    },
  );
}

/**
 * Starts syncing for this page: one engine, one pair of realtime subscriptions. Safe to call from
 * a component that mounts twice (React StrictMode): the work stops only if nobody restarts it.
 */
export function startSync(): () => void {
  clearTimeout(stopTimer);
  if (users === 0) setGone(false);
  users += 1;
  wireIfWanted();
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

/** The engine every note and doc read and write goes through. */
export async function getSyncEngine(): Promise<SyncEngine> {
  return (await ensure()).engine;
}

async function wipe(): Promise<void> {
  setGone(true);
  const pending = instance;
  instance = null;
  epoch += 1;
  unwire?.();
  unwire = undefined;
  starting = false;
  resetFirstPull();
  forgetVectors();
  resetWorkspaceMemory();
  resetWorkspaceSnapshot();
  await destroyInstance(pending);
}

/**
 * Forgets this device's copy of notes and docs, queue included (sign-out of the device); never
 * throws or hangs. Lists see it gone at once; nothing makes a new store until it is finished.
 */
export function wipeLocalCopy(): Promise<void> {
  wiping ??= wipe().finally(() => {
    wiping = null;
  });
  return wiping;
}

/**
 * Stops syncing without touching the copy or the queue: the session ended and nothing may be pushed
 * until a sign-in has shown the device was not removed. Only `resumeSync` starts it again.
 */
export function pauseSync(): void {
  paused = true;
  unwire?.();
  unwire = undefined;
}

/** After a sign-in: starts sync again if a wipe stopped it, and tries what the server refused once more. */
export async function resumeSync(): Promise<void> {
  while (wiping) await wiping;
  const wasGone = gone;
  paused = false;
  setGone(false);
  wireIfWanted();
  if (wasGone) resumed.forEach((fn) => fn());
  const live = instance ? await instance.catch(() => null) : null;
  await live?.engine.retryFailed().catch(() => undefined);
}
