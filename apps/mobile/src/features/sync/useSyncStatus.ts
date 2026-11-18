import { useEffect, useState } from 'react';
import { UNKNOWN, watchStatus, type SyncView } from '@cache/core';
import { onForget } from './forgetHooks';
import { getSyncEngine } from './syncInstance';

/** No copy and no queue: nothing can be lost, so there is nothing to wait for. */
const NO_COPY: SyncView = { status: UNKNOWN.status, waiting: 0, refused: [], conflicted: [] };

/**
 * The live engine's status: offline or not, the edits waiting, the notes refused or in conflict.
 * Neutral while the copy opens and once it is gone.
 */
export function useSyncStatus(): SyncView {
  const [view, setView] = useState<SyncView>(UNKNOWN);
  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    void getSyncEngine().then(
      (engine) => {
        if (live) stop = watchStatus(engine, setView);
      },
      // the copy cannot be opened here, so no edit is held back by it
      () => live && setView(NO_COPY),
    );
    const stopForget = onForget(() => {
      stop?.();
      stop = undefined;
      setView(NO_COPY);
    });
    return () => {
      live = false;
      stop?.();
      stopForget();
    };
  }, []);
  return view;
}
