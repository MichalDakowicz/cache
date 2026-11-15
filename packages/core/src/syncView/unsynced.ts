import type { SyncEngine } from '../sync/engineTypes';
import type { RowRef } from '../sync/types';
import { itemTitle } from '../noteView/noteText';

export interface UnsyncedItem extends RowRef {
  /** As the app names it elsewhere: a note without a title by its first words. */
  title: string;
}

/** The notes and docs with an edit not on the server, by title; a row that is gone is left out. */
export async function readUnsynced(engine: SyncEngine, refs: RowRef[]): Promise<UnsyncedItem[]> {
  const items = await Promise.all(
    refs.map(async ({ table, id }): Promise<UnsyncedItem | null> => {
      const row = await engine.row(table, id);
      if (!row) return null;
      const body = typeof row.body === 'string' ? row.body : '';
      return {
        table,
        id,
        title: itemTitle(table, body, typeof row.title === 'string' ? row.title : ''),
      };
    }),
  );
  return items.flatMap((item) => (item ? [item] : []));
}

export interface UnsyncedEdits {
  /** Notes and docs with edits not on the server: what the sheet's title and the list agree on. */
  edits: number;
  items: UnsyncedItem[];
}

/**
 * What Disconnect would throw away: `none` when everything is on the server (or there is no local
 * copy at all), the edits when they are not, and `unknown` when the copy exists but cannot be read,
 * in which case nothing may be disconnected: it could be holding edits.
 */
export async function readUnsyncedEdits(
  open: () => Promise<SyncEngine>,
  copyGone: () => boolean,
): Promise<UnsyncedEdits | 'none' | 'unknown'> {
  try {
    const engine = await open();
    const refs = await engine.unsyncedRows();
    if (refs.length === 0) return 'none';
    return { edits: refs.length, items: await readUnsynced(engine, refs).catch(() => []) };
  } catch {
    return copyGone() ? 'none' : 'unknown';
  }
}
