import type { SyncTable, ViewRow } from '@cache/core';
import { local } from './localError';
import { getSyncEngine } from './syncInstance';

/** The version of a row an editor was given; the server judges its edits against it. */
export interface Base {
  updatedAt: string;
  body: string;
}

/**
 * Local writes: durable when the promise resolves, sent to the server when it can be. A failure
 * is always a LocalError, since nothing here touches the network.
 */
export const createRow = (table: SyncTable, patch: Record<string, unknown>): Promise<ViewRow> =>
  local(async () => (await getSyncEngine()).create(table, patch));

/** `base`: what the editor was given; leave it out when the row has no earlier version to judge by. */
export const updateRow = (
  table: SyncTable,
  id: string,
  patch: Record<string, unknown>,
  base?: Base | null,
): Promise<void> =>
  local(async () => (await getSyncEngine()).update(table, id, patch, base ? { base } : undefined));

export const removeRow = (table: SyncTable, id: string): Promise<void> =>
  local(async () => (await getSyncEngine()).remove(table, id));

export const readRow = (table: SyncTable, id: string): Promise<ViewRow | null> =>
  local(async () => (await getSyncEngine()).row(table, id));
