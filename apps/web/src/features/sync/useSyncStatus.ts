import { useEffect, useState } from 'react';
import type { SyncStatus } from '@cache/core';
import { getSyncEngine } from './syncInstance';

export interface SyncView {
  status: SyncStatus;
  /** Edits not on the server yet, parked ones included. */
  waiting: number;
}

const IDLE: SyncView = {
  status: { offline: false, pending: 0, failing: false, conflicts: 0, lastSyncedAt: null },
  waiting: 0,
};

/** The engine's status, kept current. The engine opens asynchronously, so this is not a plain external store. */
export function useSyncStatus(): SyncView {
  const [view, setView] = useState<SyncView>(IDLE);

  useEffect(() => {
    let live = true;
    let ticket = 0;
    let stop: (() => void) | undefined;
    void getSyncEngine().then(
      (engine) => {
        if (!live) return;
        const read = () => {
          const mine = ++ticket;
          const status = engine.status();
          void engine.unsynced().then((waiting) => {
            if (live && mine === ticket) setView({ status, waiting });
          });
        };
        stop = engine.subscribe(read);
        read();
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  return view;
}
