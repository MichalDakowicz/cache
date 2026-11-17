import type { TagChange } from '../notes/subscribeTags';
import type { RemoteChange } from './applyChange';
import type { SyncTable } from './types';

/**
 * Turns tag events into the reads that make them show. A tag added to or taken off a note or doc
 * has the note or doc read again (its row carries the joined tags). A tag renamed or deleted
 * touches many rows, so the tables are pulled once the burst is over. A tag that is only created,
 * or updated without its name changing, changes nothing: the link to a note follows as its own event.
 */
export function createTagEvents(
  readRow: (table: SyncTable, change: RemoteChange) => void,
  pull: () => void,
  delay: number,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    handle(change: TagChange): void {
      if (change.table !== 'tags') return readRow(change.table, { type: 'update', id: change.id });
      if (change.type === 'insert' || (change.type === 'update' && !change.renamed)) return;
      clearTimeout(timer);
      timer = setTimeout(pull, delay);
    },
    cancel(): void {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
