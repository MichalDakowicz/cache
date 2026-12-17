import type { LocalStore } from './localStore';
import type { SyncRemote } from './remote';
import type { SyncTable } from './types';

// places first: a view that resolves a note's workspace or folder needs them no later than the notes;
// images last: they belong to notes and docs
export const SYNC_TABLES: readonly SyncTable[] = [
  'workspaces',
  'folders',
  'notes',
  'docs',
  'images',
];

/** Replaces the snapshot of the tables with what the server has. The queue is never touched. */
export async function pullAll(
  store: LocalStore,
  remote: SyncRemote,
  tables: readonly SyncTable[] = SYNC_TABLES,
): Promise<void> {
  for (const table of tables) {
    await store.replaceRows(table, await remote.pull(table));
  }
}
