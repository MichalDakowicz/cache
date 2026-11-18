import type { SyncEngine } from '../sync/engineTypes';
import type { RowRef, SyncStatus } from '../sync/types';
import { oldestFirst } from '../conflict/oldestFirst';

export interface SyncView {
  status: SyncStatus;
  /** Notes and docs with an edit not on the server yet, parked ones included; null until the first read. */
  waiting: number | null;
  /** The notes and docs whose edits the server refused, oldest first. */
  refused: RowRef[];
  /** The notes and docs waiting for a choice between two versions, oldest conflict first (sorted here: the store lists them by key). */
  conflicted: RowRef[];
}

const NO_STATUS: SyncStatus = {
  offline: false,
  pending: 0,
  failing: false,
  refused: 0,
  conflicts: 0,
  lastSyncedAt: null,
  pulledOnce: false,
};

/** Nothing known yet: the status is neutral and the count of waiting edits unknown. */
export const UNKNOWN: SyncView = { status: NO_STATUS, waiting: null, refused: [], conflicted: [] };

/**
 * Reports the engine's status now and after every change, with how many items have edits waiting
 * and which rows were refused or are in conflict. A read that fails keeps the last known answers
 * (or the ready ops) so the status still arrives, and an answer overtaken by a newer read is
 * dropped. Returns what stops it.
 */
export function watchStatus(engine: SyncEngine, onView: (view: SyncView) => void): () => void {
  let live = true;
  let ticket = 0;
  let last: number | null = null;
  let lastRefused: RowRef[] = [];
  let lastConflicted: RowRef[] = [];
  const read = () => {
    const mine = ++ticket;
    const status = engine.status();
    const settle = (waiting: number, refused: RowRef[], conflicted: RowRef[]) => {
      if (!live || mine !== ticket) return;
      last = waiting;
      lastRefused = refused;
      lastConflicted = conflicted;
      onView({ status, waiting, refused, conflicted });
    };
    const refused = status.refused > 0 ? engine.refusedRows() : Promise.resolve([]);
    const conflicted =
      status.conflicts > 0
        ? engine
            .conflicts()
            .then((list) => oldestFirst(list).map(({ table, id }) => ({ table, id })))
        : Promise.resolve([]);
    Promise.all([engine.unsyncedRows(), refused, conflicted]).then(
      ([rows, refusedRows, conflictedRows]) => settle(rows.length, refusedRows, conflictedRows),
      () =>
        settle(
          last ?? status.pending,
          status.refused > 0 ? lastRefused : [],
          status.conflicts > 0 ? lastConflicted : [],
        ),
    );
  };
  const stop = engine.subscribe(read);
  read();
  return () => {
    live = false;
    stop();
  };
}
