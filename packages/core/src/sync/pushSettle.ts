import type { BodyBase } from './lastOwn';
import type { LocalStore } from './localStore';
import type { QueuedOp, ServerRow } from './types';

const sameOp = (a: QueuedOp, b: QueuedOp) =>
  a.at === b.at && JSON.stringify(a.patch) === JSON.stringify(b.patch);

/** The op as it is in the store now: another tab may have folded more edits into it. */
export async function freshOp(store: LocalStore, op: QueuedOp): Promise<QueuedOp> {
  return (await store.getQueue()).find((q) => q.seq === op.seq) ?? op;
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

/**
 * Removes a pushed op (unless it grew meanwhile) and rebases the later edits of that row.
 * `onOwn` hears the same base, for saves that are not queued yet.
 */
export async function settle(
  store: LocalStore,
  op: QueuedOp,
  row: ServerRow | null,
  onOwn?: (base: BodyBase) => Promise<void> | void,
) {
  const wrote = row !== null && typeof op.patch.body === 'string';
  if (wrote) {
    const stamp = row.body === op.patch.body ? row.updated_at : op.baseUpdatedAt;
    if (stamp !== null) await onOwn?.({ updatedAt: stamp, body: op.patch.body as string });
  }
  for (const q of await store.getQueue()) {
    if (q.table !== op.table || q.id !== op.id) continue;
    if (q.seq === op.seq) {
      if (sameOp(q, op)) await store.removeOp(q.seq);
      else if (wrote) await store.updateOp(rebased(q, op, row));
    } else if (wrote && q.seq > op.seq && !q.state && typeof q.patch.body === 'string') {
      await store.updateOp(rebased(q, op, row));
    }
  }
}
