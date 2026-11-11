import type { LocalStore } from './localStore';
import type { SyncRemote } from './remote';
import type { SyncTable } from './types';

const TABLES: SyncTable[] = ['notes', 'docs'];

/** Replaces the snapshot of both tables with what the server has. The queue is never touched. */
export async function pullAll(store: LocalStore, remote: SyncRemote): Promise<void> {
  for (const table of TABLES) {
    await store.replaceRows(table, await remote.pull(table));
  }
}
