import type { SyncEngine, SyncStatus } from '@cache/core';

export interface SyncView {
  status: SyncStatus;
  /** Edits not on the server yet, parked ones included; null until the first read. */
  waiting: number | null;
}

const NO_STATUS: SyncStatus = {
  offline: false,
  pending: 0,
  failing: false,
  refused: 0,
  conflicts: 0,
  lastSyncedAt: null,
};

/** Nothing known yet: the status is neutral and the count of waiting edits unknown. */
export const UNKNOWN: SyncView = { status: NO_STATUS, waiting: null };

/**
 * Reports the engine's status now and after every change, with how many edits are waiting. A read
 * that fails keeps the last known count (or the ready ops) so the status still arrives, and an
 * answer overtaken by a newer read is dropped. Returns what stops it.
 */
export function watchStatus(engine: SyncEngine, onView: (view: SyncView) => void): () => void {
  let live = true;
  let ticket = 0;
  let last: number | null = null;
  const read = () => {
    const mine = ++ticket;
    const status = engine.status();
    const settle = (waiting: number) => {
      if (!live || mine !== ticket) return;
      last = waiting;
      onView({ status, waiting });
    };
    engine.unsynced().then(settle, () => settle(last ?? status.pending));
  };
  const stop = engine.subscribe(read);
  read();
  return () => {
    live = false;
    stop();
  };
}
