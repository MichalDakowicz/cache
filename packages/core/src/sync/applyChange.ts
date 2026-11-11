import { compareInstants } from './instant';
import type { LocalStore } from './localStore';
import type { SyncRemote } from './remote';
import type { SyncTable } from './types';

export interface RemoteChange {
  type: 'insert' | 'update' | 'delete';
  id: string;
}

/**
 * Brings one row of the snapshot up to date from a realtime event, without reading the tables.
 * A read that is older than what the snapshot already holds (a pull or a push got there first)
 * is ignored, so a late event can never move a row back.
 */
export async function applyRemoteChange(
  store: LocalStore,
  remote: SyncRemote,
  table: SyncTable,
  change: RemoteChange,
): Promise<void> {
  if (change.type === 'delete') return store.deleteRows(table, [change.id]);
  const fresh = await remote.fetch(table, change.id);
  if (!fresh) return store.deleteRows(table, [change.id]);
  const held = await store.getRow(table, change.id);
  if (held && compareInstants(fresh.updated_at, held.updated_at) < 0) return;
  await store.putRows(table, [fresh]);
}
