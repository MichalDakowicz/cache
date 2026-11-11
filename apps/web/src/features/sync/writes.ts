import type { SyncTable, ViewRow } from '@cache/core';
import { getSyncEngine } from './syncInstance';

/** Local writes: durable when the promise resolves, sent to the server when it can be. */
export const createRow = async (
  table: SyncTable,
  patch: Record<string, unknown>,
): Promise<ViewRow> => (await getSyncEngine()).create(table, patch);

export const updateRow = async (
  table: SyncTable,
  id: string,
  patch: Record<string, unknown>,
): Promise<void> => (await getSyncEngine()).update(table, id, patch);

export const removeRow = async (table: SyncTable, id: string): Promise<void> =>
  (await getSyncEngine()).remove(table, id);

export const readRow = async (table: SyncTable, id: string): Promise<ViewRow | null> =>
  (await getSyncEngine()).row(table, id);
