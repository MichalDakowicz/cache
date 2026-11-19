import type { BodyBase } from './lastOwn';
import type { LocalStore, QueuePlan } from './localStore';
import type { QueuedOp, ServerRow } from './types';

const sameOp = (a: QueuedOp, b: QueuedOp) =>
  a.at === b.at && JSON.stringify(a.patch) === JSON.stringify(b.patch);

/**
 * Changes an op as it is in the queue at that moment, in one store step: another tab may have
 * folded more typing into it, and that must not be overwritten with an older copy. Nothing
 * happens when the op is gone. `also` adds to the same step (a conflict record, say).
 */
export async function amendOp(
  store: LocalStore,
  op: QueuedOp,
  amend: (cur: QueuedOp) => QueuedOp,
  also?: (cur: QueuedOp) => Pick<QueuePlan, 'putConflict'>,
): Promise<void> {
  await store.mutateQueue((queue) => {
    const cur = queue.find((q) => q.seq === op.seq);
    return cur ? { put: [amend(cur)], ...also?.(cur) } : {};
  });
}

/**
 * Later edits of the same row were typed on top of this one, so they must not conflict with it:
 * they now build on what was just sent. When the server merged someone else's text in, the
 * written body differs and the old stamp stays, which sends them through the merge instead.
 */
function rebased(q: QueuedOp, sent: QueuedOp, row: ServerRow): QueuedOp {
  const exact = row.body === sent.patch.body;
  return {
    ...q,
    baseBody: sent.patch.body as string,
    baseUpdatedAt: exact ? row.updated_at : q.baseUpdatedAt,
  };
}

export interface Landed {
  op: QueuedOp;
  row: ServerRow | null;
  onOwn?: ((base: BodyBase) => Promise<void> | void) | undefined;
}

/**
 * Removes pushed ops (unless one grew meanwhile) and rebases the later edits of those rows, in one
 * store step: typing folded into a later op meanwhile is never overwritten with an older copy.
 * `onOwn` hears the same base, for saves that are not queued yet.
 */
export async function settleAll(store: LocalStore, items: Landed[]) {
  const byRow = new Map<string, { item: Landed; written: ServerRow | null }>();
  for (const item of items) {
    const { op, row } = item;
    const written = row !== null && typeof op.patch.body === 'string' ? row : null;
    if (written) {
      const stamp = written.body === op.patch.body ? written.updated_at : op.baseUpdatedAt;
      if (stamp !== null) await item.onOwn?.({ updatedAt: stamp, body: op.patch.body as string });
    }
    byRow.set(`${op.table}:${op.id}`, { item, written });
  }
  await store.mutateQueue((queue) => {
    const remove: number[] = [];
    const put: QueuedOp[] = [];
    for (const q of queue) {
      const hit = byRow.get(`${q.table}:${q.id}`);
      if (!hit) continue;
      const { op } = hit.item;
      const { written } = hit;
      if (q.seq === op.seq) {
        if (sameOp(q, op)) remove.push(q.seq);
        else if (written) put.push(rebased(q, op, written));
      } else if (written && q.seq > op.seq && !q.state && typeof q.patch.body === 'string') {
        put.push(rebased(q, op, written));
      }
    }
    return { remove, put };
  });
}

export const settle = (
  store: LocalStore,
  op: QueuedOp,
  row: ServerRow | null,
  onOwn?: (base: BodyBase) => Promise<void> | void,
) => settleAll(store, [{ op, row, onOwn }]);
