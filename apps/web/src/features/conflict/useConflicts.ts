import { useEffect, useState, useSyncExternalStore } from 'react';
import type { SyncConflict } from '@cache/core';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from '../sync/syncInstance';
import { watchConflicts } from './watchConflicts';

const NONE: SyncConflict[] = [];

/** The parked conflicts, kept current; none while the local copy is gone. */
export function useConflicts(): SyncConflict[] {
  const [list, setList] = useState<SyncConflict[]>(NONE);
  const gone = useSyncExternalStore(subscribeLocalCopy, isLocalCopyGone);

  useEffect(() => {
    if (gone) return;
    let stop: (() => void) | undefined;
    let live = true;
    void getSyncEngine().then(
      (engine) => {
        if (live) stop = watchConflicts(engine, setList);
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
      setList(NONE);
    };
  }, [gone]);

  return gone ? NONE : list;
}
