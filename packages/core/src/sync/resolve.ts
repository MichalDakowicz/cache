import { rederive } from './content';
import type { LocalStore } from './localStore';
import { merge3 } from './merge3';
import type { ConflictChoice, QueuedOp, SyncTable } from './types';

/**
 * Applies the owner's choice to a parked edit. 'theirs' drops it; 'mine' and 'both' make it
 * ready again, based on the version it clashed with, so the next push is accepted (or parks again
 * if the row moved on once more).
 */
export async function resolveConflict(
  store: LocalStore,
  table: SyncTable,
  id: string,
  choice: ConflictChoice,
): Promise<void> {
  const conflict = (await store.getConflicts()).find((c) => c.table === table && c.id === id);
  if (!conflict) return;
  const parked = (await store.getQueue()).find(
    (o) => o.table === table && o.id === id && o.state === 'parked-conflict',
  );
  if (parked && choice === 'theirs') {
    await store.removeOp(parked.seq);
  } else if (parked) {
    const body =
      choice === 'mine'
        ? conflict.mine
        : merge3(conflict.base ?? '', conflict.mine, conflict.theirs).text;
    const ready: QueuedOp = {
      ...parked,
      patch: rederive(table, parked.patch, body, false),
      baseUpdatedAt: conflict.theirsUpdatedAt,
      baseBody: conflict.theirs,
      attempts: 0,
    };
    delete ready.state;
    await store.updateOp(ready);
  }
  await store.removeConflict(table, id);
}
