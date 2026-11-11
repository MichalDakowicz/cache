import type { SyncEngine, SyncTable, ViewRow } from '@cache/core';

export interface FirstPull {
  settled: () => boolean;
  whenSettled: () => Promise<void>;
}

/**
 * A row asked for by id or address (a reload on `#note=`, a search result, a note made on another
 * device): this device's copy first, then the first pull, then the server for that one row. Only
 * a row that is still missing after all of that is missing.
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
  await engine.applyChange(table, { type: 'update', id }).catch(() => undefined);
  return engine.row(table, id);
}
