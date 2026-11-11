import type { SyncEngine, SyncTable, ViewRow } from '@cache/core';

export interface FirstPull {
  settled: () => boolean;
  whenSettled: () => Promise<void>;
  /** How many single-row server reads have failed so far; a change means a lookup did not get through. */
  fetchFailures?: () => number;
}

/** The server could not be asked: the row is not known to be missing. */
export class LookupFailed extends Error {
  constructor() {
    super('Could not look the row up');
    this.name = 'LookupFailed';
  }
}

/**
 * A row asked for by id or address (a reload on `#note=`, a search result, a note made on another
 * device): this device's copy first, then the first pull, then the server for that one row. Only
 * a row that is still missing after all of that is missing. If the server could not be reached for
 * that last read (the engine swallows it), the lookup fails instead of claiming the row is gone.
 */
export async function findRow(
  engine: Pick<SyncEngine, 'row' | 'applyChange' | 'status'>,
  firstPull: FirstPull,
  table: SyncTable,
  id: string,
): Promise<ViewRow | null> {
  let row = await engine.row(table, id);
  if (row) return row;
  if (!firstPull.settled()) {
    await firstPull.whenSettled();
    row = await engine.row(table, id);
    if (row) return row;
  }
  if (engine.status().offline) return null;
  const failures = firstPull.fetchFailures?.() ?? 0;
  await engine.applyChange(table, { type: 'update', id }).catch(() => undefined);
  row = await engine.row(table, id);
  if (!row && (firstPull.fetchFailures?.() ?? 0) !== failures) throw new LookupFailed();
  return row;
}
