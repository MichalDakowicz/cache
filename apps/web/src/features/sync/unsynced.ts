import type { RowRef, SyncEngine } from '@cache/core';
import { itemTitle } from '../conflict/sheetText';

export interface UnsyncedItem extends RowRef {
  /** As the app names it elsewhere: a note without a title by its first words. */
  title: string;
}

/** The notes and docs with an edit not on the server, by title; a row that is gone is left out. */
export async function readUnsynced(engine: SyncEngine): Promise<UnsyncedItem[]> {
  const refs = await engine.unsyncedRows();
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
