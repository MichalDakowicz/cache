import type { LocalStore } from './localStore';
import type { SyncRemote } from './remote';
import type { SyncTable } from './types';

// workspaces first: a view that resolves a note's workspace needs them no later than the notes
const TABLES: SyncTable[] = ['workspaces', 'notes', 'docs'];

/** Replaces the snapshot of the tables with what the server has. The queue is never touched. */
export async function pullAll(
  store: LocalStore,
  remote: SyncRemote,
  tables: SyncTable[] = TABLES,
): Promise<void> {
  for (const table of tables) {
    await store.replaceRows(table, await remote.pull(table));
  }
}
