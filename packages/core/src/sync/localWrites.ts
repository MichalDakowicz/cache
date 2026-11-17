import { local } from './localError';
import type { SyncEngine } from './engineTypes';
import type { SyncTable, ViewRow } from './types';

/** The version of a row an editor was given; the server judges its edits against it. */
export interface Base {
  updatedAt: string;
  body: string;
}

export interface LocalWrites {
  /** `id`: the row's id when the caller must know it before the write (a retry then lands on the same row). */
  createRow: (table: SyncTable, patch: Record<string, unknown>, id?: string) => Promise<ViewRow>;
  /** `base`: what the editor was given; leave it out when the row has no earlier version to judge by. */
  updateRow: (
    table: SyncTable,
    id: string,
    patch: Record<string, unknown>,
    base?: Base | null,
  ) => Promise<void>;
  removeRow: (table: SyncTable, id: string) => Promise<void>;
  readRow: (table: SyncTable, id: string) => Promise<ViewRow | null>;
}

/**
 * Local writes: durable when the promise resolves, sent to the server when it can be. Nothing here
 * waits for the network: a failure is a LocalError, except an ApiError that comes up through the
 * engine (see `local`). `getEngine` is the app's one engine.
 */
export function createLocalWrites(getEngine: () => Promise<SyncEngine>): LocalWrites {
  return {
    createRow: (table, patch, id) =>
      local(async () => (await getEngine()).create(table, patch, id)),
    updateRow: (table, id, patch, base) =>
      local(async () => (await getEngine()).update(table, id, patch, base ? { base } : undefined)),
    removeRow: (table, id) => local(async () => (await getEngine()).remove(table, id)),
    readRow: (table, id) => local(async () => (await getEngine()).row(table, id)),
  };
}
