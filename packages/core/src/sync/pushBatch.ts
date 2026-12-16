import { ApiError } from '../request';
import { isFlagOnly } from './coalesce';
import { settleAll } from './pushSettle';
import { refreshTagsMany } from './tags';
import type { PushDeps } from './push';
import type { QueuedOp, ServerRow } from './types';

/** One insert and one settle for this many creates: a big import is a few dozen requests. */
const BATCH_SIZE = 100;

/** What a refused batch looks like to the caller, which then sends the creates one by one. */
const DUPLICATE = '23505';

const rowKey = (o: { table: string; id: string }) => `${o.table}:${o.id}`;

/**
 * The next ops to send: the first ready one, and, when it is a create, the creates of the same
 * table right behind it. Rows with a parked op wait for the choice, rows given up on this round
 * are skipped, and `solo` holds the ops whose batch was refused and now go out one at a time.
 */
export function nextRun(
  queue: QueuedOp[],
  skipped: Set<string>,
  solo: Set<number>,
  canBatch: boolean,
): QueuedOp[] {
  const blocked = new Set(queue.filter((o) => o.state).map(rowKey));
  const failed = new Set(queue.filter((o) => o.state === 'parked-failed').map(rowKey));
  const unmade = new Set(queue.filter((o) => o.kind === 'create').map(rowKey));
  const waiting = new Set<string>();
  // a row waits for the workspace, note or doc it belongs to while that is still to be made
  const parentOf = (o: QueuedOp): string | null => {
    const p = o.patch;
    if (o.table === 'images') {
      if (typeof p.note_id === 'string') return rowKey({ table: 'notes', id: p.note_id });
      if (typeof p.doc_id === 'string') return rowKey({ table: 'docs', id: p.doc_id });
      return null;
    }
    if (o.table === 'workspaces' || typeof p.workspace_id !== 'string') return null;
    return rowKey({ table: 'workspaces', id: p.workspace_id });
  };
  // flag-only ops (keep-out, move) skip a text conflict, never a refused op or an unmade parent
  const ready = (o: QueuedOp) => {
    const key = rowKey(o);
    if (o.state || skipped.has(key) || waiting.has(key)) return false;
    if (isFlagOnly(o.patch) ? failed.has(key) : blocked.has(key)) return false;
    const parent = parentOf(o);
    if (parent !== null && unmade.has(parent)) {
      waiting.add(key);
      return false;
    }
    return true;
  };
  const first = queue.find(ready);
  if (!first) return [];
  if (!canBatch || first.kind !== 'create' || solo.has(first.seq)) return [first];
  const run = [first];
  const rows = new Set([rowKey(first)]);
  for (const q of queue) {
    if (q.seq <= first.seq || !ready(q)) continue;
    if (q.kind !== 'create' || q.table !== first.table || solo.has(q.seq) || rows.has(rowKey(q))) {
      break;
    }
    run.push(q);
    rows.add(rowKey(q));
    if (run.length === BATCH_SIZE) break;
  }
  return run;
}

/**
 * Sends creates in one insert. A refusal leaves the queue as it was (the ops are marked sent, like a
 * single create) so the caller can send them one at a time, which finds the row at fault.
 */
export async function pushCreates(
  d: PushDeps,
  run: QueuedOp[],
  insertMany: (table: QueuedOp['table'], rows: Record<string, unknown>[]) => Promise<ServerRow[]>,
) {
  const { table } = run[0] as QueuedOp;
  const seqs = new Set(run.map((o) => o.seq));
  // `run` was read earlier: send each op as it is in the queue now, and none that left it meanwhile
  let sent: QueuedOp[] = [];
  await d.store.mutateQueue((queue) => {
    sent = queue.filter((q) => seqs.has(q.seq));
    return { put: sent.map((q) => ({ ...q, sent: true })) };
  });
  if (sent.length === 0) return;
  const back = new Map(
    (
      await insertMany(
        table,
        sent.map((op) => ({ ...op.patch, id: op.id })),
      )
    ).map((r) => [r.id, r]),
  );
  const rows = sent.map((op) => back.get(op.id));
  const whole = rows.every((r, i) => {
    const body = (sent[i] as QueuedOp).patch.body;
    return r !== undefined && (typeof body !== 'string' || r.body === body);
  });
  if (!whole) throw new ApiError('The batch did not come back as sent', 409, DUPLICATE);
  const tagged = await refreshTagsMany(d.store, d.remote, table, rows as ServerRow[]);
  await d.store.putRows(table, tagged);
  await settleAll(
    d.store,
    sent.map((op, i) => ({
      op,
      row: tagged[i] as ServerRow,
      onOwn:
        op.origin === undefined
          ? undefined
          : (base) => d.onOwn(op.origin as string, op.table, op.id, base),
    })),
  );
}
