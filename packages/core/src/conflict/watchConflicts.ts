import type { SyncEngine } from '../sync/engineTypes';
import type { SyncConflict } from '../sync/types';
import { oldestFirst } from './oldestFirst';

/**
 * Reports the engine's parked conflicts, oldest first, now and after every change. With none parked the store
 * is not read at all. An answer overtaken by a newer read is dropped. Returns what stops it.
 */
export function watchConflicts(
  engine: Pick<SyncEngine, 'conflicts' | 'status' | 'subscribe'>,
  onList: (list: SyncConflict[]) => void,
): () => void {
  let live = true;
  let ticket = 0;
  let any = true;
  const read = () => {
    const mine = ++ticket;
    if (!any && engine.status().conflicts === 0) return;
    engine.conflicts().then(
      (list) => {
        if (!live || mine !== ticket) return;
        any = list.length > 0;
        onList(oldestFirst(list));
      },
      // the store is unreadable right now; the last list stays
      () => undefined,
    );
  };
  const stop = engine.subscribe(read);
  read();
  return () => {
    live = false;
    stop();
  };
}
