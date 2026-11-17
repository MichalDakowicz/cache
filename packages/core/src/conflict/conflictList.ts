import type { SyncEngine } from '../sync/engineTypes';
import type { SyncConflict } from '../sync/types';
import { watchConflicts } from './watchConflicts';

const NONE: SyncConflict[] = [];

interface Deps {
  engine: () => Promise<SyncEngine>;
  /** True while this device has no local copy (wiped, not signed in again). */
  gone: () => boolean;
  /** Calls the listener when the copy goes or comes back; returns what stops it. */
  onCopyChange: (listener: () => void) => () => void;
}

/**
 * The parked conflicts, shared by every card and open item: one engine watch while anything
 * listens. No conflicts while the local copy is gone.
 */
export function createConflictList({ engine, gone, onCopyChange }: Deps) {
  let list = NONE;
  const listeners = new Set<() => void>();
  let stopWatch: (() => void) | undefined;
  let stopCopy: (() => void) | undefined;
  let generation = 0;

  const set = (next: SyncConflict[]) => {
    list = next;
    listeners.forEach((l) => l());
  };

  const watch = () => {
    const mine = ++generation;
    stopWatch?.();
    stopWatch = undefined;
    if (list !== NONE) set(NONE);
    if (gone()) return;
    void engine().then(
      (e) => {
        if (mine === generation) stopWatch = watchConflicts(e, set);
      },
      () => undefined,
    );
  };

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      if (listeners.size === 1) {
        stopCopy = onCopyChange(watch);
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
    },
    get: (): SyncConflict[] => list,
  };
}
