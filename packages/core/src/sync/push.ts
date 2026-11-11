import { ApiError, isPermanentError } from '../request';
import { rederive } from './content';
import type { LocalStore } from './localStore';
import { merge3 } from './merge3';
import { freshOp, refreshTags, settle } from './pushSettle';
import type { SyncRemote } from './remote';
import { isNetworkError } from './status';
import type { QueuedOp, ServerRow } from './types';

export interface PushDeps {
  store: LocalStore;
  remote: SyncRemote;
  now: () => Date;
  /** The op being sent, so a save made meanwhile is appended instead of folded into it. */
  setBusy: (seq: number | undefined) => void;
  onChange: () => void;
}

export type PushOutcome =
  { kind: 'ok'; touched: boolean } | { kind: 'offline' } | { kind: 'retry' };

const MAX_ROUNDS = 3;
const SERVER_OWNED = ['updated_at', 'fts', 'edited_by', 'note_tags', 'doc_tags'];
const bodyOf = (row: ServerRow): string => (typeof row.body === 'string' ? row.body : '');

/** Ready ops in order, skipping rows that have a parked op: later edits wait for the user's choice. */
function nextReady(queue: QueuedOp[]): QueuedOp | undefined {
  const blocked = new Set(queue.filter((o) => o.state).map((o) => `${o.table}:${o.id}`));
  return queue.find((o) => !o.state && !blocked.has(`${o.table}:${o.id}`));
}

async function landed(d: PushDeps, op: QueuedOp, row: ServerRow) {
  await d.store.putRows(op.table, [row]);
  await settle(d.store, op, row);
  await refreshTags(d.store, d.remote, row, op.table);
}

/** An insert that found the row already there (an earlier attempt) may hold older text: send ours as an edit. */
async function afterInsert(d: PushDeps, op: QueuedOp, row: ServerRow) {
  if (typeof op.patch.body !== 'string' || row.body === op.patch.body) return landed(d, op, row);
  await d.store.putRows(op.table, [row]);
  const cur = await freshOp(d.store, op);
  await d.store.updateOp({
    ...cur,
    kind: 'update',
    baseUpdatedAt: row.updated_at,
    baseBody: bodyOf(row),
  });
}

async function recreate(d: PushDeps, op: QueuedOp) {
  const old = await d.store.getRow(op.table, op.id);
  const columns = Object.fromEntries(
    Object.entries(old ?? {}).filter(([k]) => !SERVER_OWNED.includes(k)),
  );
  await afterInsert(d, op, await d.remote.insert(op.table, { ...columns, ...op.patch, id: op.id }));
}

async function park(
  d: PushDeps,
  op: QueuedOp,
  theirs: ServerRow,
  mine: string,
  base: string | null,
) {
  await d.store.putConflict({
    table: op.table,
    id: op.id,
    mine,
    theirs: bodyOf(theirs),
    base,
    theirsUpdatedAt: theirs.updated_at,
    editedBy: typeof theirs.edited_by === 'string' ? theirs.edited_by : null,
    at: d.now().toISOString(),
  });
  await d.store.putRows(op.table, [theirs]);
  await d.store.updateOp({ ...(await freshOp(d.store, op)), state: 'parked-conflict' });
}

async function pushBody(d: PushDeps, op: QueuedOp) {
  const { table, id } = op;
  let patch = op.patch;
  let base = op.baseUpdatedAt;
  let baseBody = op.baseBody;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const row = await d.remote.update(table, id, patch, base);
    if (row) return landed(d, op, row);
    const theirs = await d.remote.fetch(table, id);
    if (!theirs) return recreate(d, op);
    const theirBody = bodyOf(theirs);
    if (theirBody === patch.body) {
      await d.store.putRows(table, [theirs]);
      return settle(d.store, op, theirs);
    }
    base = theirs.updated_at;
    if (theirBody === baseBody) continue;
    const merged = merge3(baseBody ?? '', String(patch.body), theirBody);
    if (!merged.clean) return park(d, op, theirs, String(patch.body), baseBody);
    patch = rederive(table, patch, merged.text, theirs.kind === 'link');
    baseBody = theirBody;
  }
  throw new ApiError('The row kept changing while it was saved', 503, 'SYNC_CONTENDED');
}

async function pushOne(d: PushDeps, op: QueuedOp) {
  const { table, id } = op;
  if (op.kind === 'create') {
    return afterInsert(d, op, await d.remote.insert(table, { ...op.patch, id }));
  }
  if (op.kind === 'delete') {
    await d.remote.remove(table, id);
    await d.store.deleteRows(table, [id]);
    return settle(d.store, op, null);
  }
  if ('body' in op.patch) return pushBody(d, op);
  const row = await d.remote.update(table, id, op.patch, null);
  if (!row) await d.store.deleteRows(table, [id]);
  else await d.store.putRows(table, [row]);
  return settle(d.store, op, null);
}

/** Sends the ready ops in order. Stops at the first op that cannot be sent right now. */
export async function pushQueue(d: PushDeps): Promise<PushOutcome> {
  let touched = false;
  for (;;) {
    const op = nextReady(await d.store.getQueue());
    if (!op) return { kind: 'ok', touched };
    d.setBusy(op.seq);
    try {
      await pushOne(d, op);
      touched = true;
    } catch (e) {
      if (isNetworkError(e)) return { kind: 'offline' };
      const cur = await freshOp(d.store, op);
      if (isPermanentError(e)) {
        touched = true;
        await d.store.updateOp({ ...cur, state: 'parked-failed' });
      } else {
        await d.store.updateOp({ ...cur, attempts: (cur.attempts ?? 0) + 1 });
        return { kind: 'retry' };
      }
    } finally {
      d.setBusy(undefined);
      d.onChange();
    }
  }
}
