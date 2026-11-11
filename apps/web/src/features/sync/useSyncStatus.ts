import { useEffect, useState, useSyncExternalStore } from 'react';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from './syncInstance';
import { UNKNOWN, watchStatus, type SyncView } from './watchStatus';

export type { SyncView };

/** No copy and no queue: nothing can be lost, so there is nothing to wait for. */
const NO_COPY: SyncView = { status: UNKNOWN.status, waiting: 0, refused: [], conflicted: [] };

/**
 * The live engine's status, kept current. The engine opens asynchronously, and a sign-out wipe
 * followed by a sign-in builds a new one, so it follows the local copy: neutral while it is gone,
 * and subscribed afresh to the new engine after.
 */
export function useSyncStatus(): SyncView {
  const [view, setView] = useState<SyncView>(UNKNOWN);
  const gone = useSyncExternalStore(subscribeLocalCopy, isLocalCopyGone);

  useEffect(() => {
    if (gone) return;
    setView(UNKNOWN);
    let stop: (() => void) | undefined;
    let live = true;
    void getSyncEngine().then(
      (engine) => {
        if (live) stop = watchStatus(engine, setView);
      },
      // the copy cannot be opened here, so no edit is held back by it
      () => live && setView(NO_COPY),
    );
    return () => {
      live = false;
      stop?.();
    };
  }, [gone]);

  return gone ? NO_COPY : view;
}
