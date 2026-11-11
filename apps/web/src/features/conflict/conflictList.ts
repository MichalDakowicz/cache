import type { SyncConflict } from '@cache/core';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from '../sync/syncInstance';
import { watchConflicts } from './watchConflicts';

const NONE: SyncConflict[] = [];

/**
 * The parked conflicts, shared by every card and open item: one engine watch while anything
 * listens. No conflicts while the local copy is gone.
 */
let list = NONE;
const listeners = new Set<() => void>();
let stopWatch: (() => void) | undefined;
let stopCopy: (() => void) | undefined;
let generation = 0;

function set(next: SyncConflict[]): void {
  list = next;
  listeners.forEach((l) => l());
}

function watch(): void {
  const mine = ++generation;
  stopWatch?.();
  stopWatch = undefined;
  if (list !== NONE) set(NONE);
  if (isLocalCopyGone()) return;
  void getSyncEngine().then(
    (engine) => {
      if (mine === generation) stopWatch = watchConflicts(engine, set);
    },
    () => undefined,
  );
}

export function subscribeConflicts(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    stopCopy = subscribeLocalCopy(watch);
    watch();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    generation++;
    stopCopy?.();
    stopWatch?.();
    stopCopy = stopWatch = undefined;
    list = NONE;
  };
}

export const getConflicts = (): SyncConflict[] => list;
