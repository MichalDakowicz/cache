import type { RowRef, SyncEngine, SyncStatus } from '@cache/core';

export interface SyncView {
  status: SyncStatus;
  /** Edits not on the server yet, parked ones included; null until the first read. */
  waiting: number | null;
  /** The notes and docs whose edits the server refused, oldest first. */
  refused: RowRef[];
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
export const UNKNOWN: SyncView = { status: NO_STATUS, waiting: null, refused: [] };

/**
 * Reports the engine's status now and after every change, with how many edits are waiting and
 * which rows were refused. A read that fails keeps the last known answers (or the ready ops) so
 * the status still arrives, and an answer overtaken by a newer read is dropped. Returns what
 * stops it.
 */
export function watchStatus(engine: SyncEngine, onView: (view: SyncView) => void): () => void {
  let live = true;
  let ticket = 0;
  let last: number | null = null;
  let lastRefused: RowRef[] = [];
  const read = () => {
    const mine = ++ticket;
    const status = engine.status();
    const settle = (waiting: number, refused: RowRef[]) => {
      if (!live || mine !== ticket) return;
      last = waiting;
      lastRefused = refused;
      onView({ status, waiting, refused });
    };
    const refused = status.refused > 0 ? engine.refusedRows() : Promise.resolve([]);
    Promise.all([engine.unsynced(), refused]).then(
      ([waiting, rows]) => settle(waiting, rows),
      () => settle(last ?? status.pending, status.refused > 0 ? lastRefused : []),
    );
  };
  const stop = engine.subscribe(read);
  read();
  return () => {
    live = false;
    stop();
  };
}
