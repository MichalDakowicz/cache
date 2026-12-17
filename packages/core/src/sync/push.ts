import { ApiError, isPermanentError } from '../request';
import { pullAll } from './pull';
import { rederive } from './content';
import type { BodyBase } from './lastOwn';
import type { LocalStore } from './localStore';
import { merge3 } from './merge3';
import { changesHierarchy } from './placementOps';
import { nextRun, pushCreates } from './pushBatch';
import { amendOp, settle } from './pushSettle';
import { announceSaved } from './saved';
import { rehome } from './rehome';
import type { SyncRemote } from './remote';
import { FAILING_ATTEMPTS, isNetworkError } from './status';
import { refreshTags, retryDirtyTags } from './tags';
import { isTombstoned } from './tombstones';
import {
  isContentTable,
  isPlace,
  type ContentTable,
  type QueuedOp,
  type ServerRow,
  type SyncTable,
} from './types';

export interface PushDeps {
  store: LocalStore;
  remote: SyncRemote;
  now: () => Date;
  /** The op being sent, so a save made meanwhile is appended instead of folded into it. */
  setBusy: (seq: number | undefined) => void;
  /** Awaited, so the status is current before the next op goes out. */
  onChange: () => Promise<void> | void;
  /** What later saves of this row now build on, per tab (origin) that queued the text that landed. */
  onOwn: (origin: string, table: SyncTable, id: string, base: BodyBase) => Promise<void> | void;
}

export type PushOutcome =
  { kind: 'ok'; touched: boolean } | { kind: 'offline' } | { kind: 'retry' };

const MAX_ROUNDS = 3;
const SERVER_OWNED = [
  'updated_at',
  'fts',
  'edited_by',
  'note_tags',
  'doc_tags',
  'is_main',
  'deleted_at',
  'deleted_contents',
];
const FOREIGN_KEY = '23503';
const bodyOf = (row: ServerRow): string => (typeof row.body === 'string' ? row.body : '');
const rowKey = (o: { table: string; id: string }) => `${o.table}:${o.id}`;

async function landed(d: PushDeps, op: QueuedOp, row: ServerRow) {
  await d.store.putRows(op.table, [row]);
  await settle(
    d.store,
    op,
    row,
    op.origin === undefined
      ? undefined
      : (base) => d.onOwn(op.origin as string, op.table, op.id, base),
  );
  await refreshTags(d.store, d.remote, op.table, row.id, row.body);
}

/** A doc whose source note is gone must still land: the link is the part that is dropped. */
async function insertRow(d: PushDeps, table: SyncTable, row: Record<string, unknown>) {
  try {
    return await d.remote.insert(table, row);
  } catch (e) {
    if (table === 'docs' && row.from_note_id && e instanceof ApiError && e.code === FOREIGN_KEY) {
      return d.remote.insert(table, { ...row, from_note_id: null });
    }
    throw e;
  }
}

/** An insert that found the row already there (an earlier attempt) may hold older text: send ours as an edit. */
async function afterInsert(d: PushDeps, op: QueuedOp, row: ServerRow) {
  if (typeof op.patch.body !== 'string' || row.body === op.patch.body) return landed(d, op, row);
  await d.store.putRows(op.table, [row]);
  await amendOp(d.store, op, (cur) => ({
    ...cur,
    kind: 'update',
    sent: false,
    baseUpdatedAt: row.updated_at,
    baseBody: bodyOf(row),
  }));
}

async function recreate(d: PushDeps, op: QueuedOp) {
  if (await isTombstoned(d.store, op.table, op.id)) return d.store.removeOp(op.seq);
  const old = await d.store.getRow(op.table, op.id);
  const columns = Object.fromEntries(
    Object.entries(old ?? {}).filter(([k]) => !SERVER_OWNED.includes(k)),
  );
  const row = { ...columns, ...op.patch, id: op.id };
  await afterInsert(d, op, await insertRow(d, op.table, row));
}

async function park(d: PushDeps, op: QueuedOp, theirs: ServerRow) {
  await d.store.putRows(op.table, [theirs]);
  await amendOp(
    d.store,
    op,
    (cur) => ({ ...cur, state: 'parked-conflict' }),
    (cur) => ({
      putConflict: {
        // only text edits park, and only notes and docs have text
        table: op.table as ContentTable,
        id: op.id,
        mine: String(cur.patch.body),
        theirs: bodyOf(theirs),
        base: cur.baseBody,
        theirsUpdatedAt: theirs.updated_at,
        editedBy: typeof theirs.edited_by === 'string' ? theirs.edited_by : null,
        mineOffline: cur.madeOffline === true,
        at: d.now().toISOString(),
      },
    }),
  );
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
    if (theirBody === patch.body) return landed(d, op, theirs);
    base = theirs.updated_at;
    if (theirBody === baseBody) continue;
    const merged = merge3(baseBody ?? '', String(patch.body), theirBody);
    if (!merged.clean) return park(d, op, theirs);
    patch = rederive(table, patch, merged.text, theirs.kind === 'link', op.baseBody);
    baseBody = theirBody;
  }
  throw new ApiError('The row kept changing while it was saved', 503, 'SYNC_CONTENDED');
}

/** `onRefreshFailed`: a pull after a write that landed failed, so the next round must pull. */
async function pushOne(d: PushDeps, op: QueuedOp, onRefreshFailed: () => void) {
  const { table, id } = op;
  if (op.kind === 'create') {
    // from here on a delete must go to the server too: the row may already be there
    await amendOp(d.store, op, (cur) => ({ ...cur, sent: true }));
    return afterInsert(d, op, await insertRow(d, table, { ...op.patch, id }));
  }
  if (op.kind === 'delete') {
    await d.remote.remove(table, id);
    await d.store.deleteRows(table, [id]);
    return settle(d.store, op, null);
  }
  if (await isTombstoned(d.store, table, id)) return d.store.removeOp(op.seq);
  if ('body' in op.patch) return pushBody(d, op);
  const row = await d.remote.update(table, id, op.patch, null);
  if (!row) await d.store.deleteRows(table, [id]);
  else await d.store.putRows(table, [row]);
  await settle(d.store, op, null);
  // Deleting or restoring a workspace or folder moved or trashed notes and docs (and folders) on the
  // server. The write is settled first: a refresh that fails is made up by the retry's pull, never
  // by sending it again.
  if (isPlace(table) && 'deleted_at' in op.patch) {
    try {
      await pullAll(d.store, d.remote, ['folders', 'notes', 'docs']);
    } catch (e) {
      if (isNetworkError(e)) throw e;
      onRefreshFailed();
    }
  }
}

/**
 * Sends the ready ops in order. A row that keeps failing is skipped for the rest of the round so
 * the others still go out; the round then still asks for a retry.
 */
export async function pushQueue(d: PushDeps): Promise<PushOutcome> {
  let touched = false;
  let stuck = false;
  let pullLater = false;
  const skipped = new Set<string>();
  await retryDirtyTags(d.store, d.remote);
  const solo = new Set<number>();
  const insertMany = d.remote.insertMany?.bind(d.remote);
  // read once, and again only after a folder or workspace write: nothing else changes the tree
  let folders: ServerRow[] | null = null;
  for (;;) {
    const queue = await d.store.getQueue();
    const needsHierarchy =
      queue.some((op) => op.table === 'folders') && queue.some(changesHierarchy);
    if (needsHierarchy) folders ??= await d.store.getRows('folders');
    const run = nextRun(
      queue,
      skipped,
      solo,
      insertMany !== undefined,
      needsHierarchy ? (folders ?? []) : [],
    );
    const op = run[0];
    if (!op) return stuck || pullLater ? { kind: 'retry' } : { kind: 'ok', touched };
    d.setBusy(op.seq);
    try {
      if (run.length > 1 && insertMany) {
        try {
          await pushCreates(d, run, insertMany);
        } catch (e) {
          // anything but a refusal is handled like a single op's failure, on the first of the run
          if (!isPermanentError(e)) throw e;
          for (const o of run) solo.add(o.seq);
          continue;
        }
        for (const o of run) if (isContentTable(o.table)) announceSaved(o.table, o.id);
      } else {
        await pushOne(d, op, () => {
          pullLater = true;
        });
        if (op.kind !== 'delete' && isContentTable(op.table)) announceSaved(op.table, op.id);
      }
      touched = true;
    } catch (e) {
      if (isNetworkError(e)) return { kind: 'offline' };
      if (isPermanentError(e) && !isContentTable(op.table)) {
        // nothing shows a refused workspace, folder or image row: it is dropped and the server's copy taken back
        touched = true;
        if (op.kind === 'create' && isPlace(op.table))
          await rehome(d.store, op.table, op.id, op.seq);
        else await d.store.removeOp(op.seq);
        await pullAll(d.store, d.remote, [op.table]);
      } else if (isPermanentError(e)) {
        touched = true;
        await amendOp(d.store, op, (cur) => ({ ...cur, state: 'parked-failed' }));
      } else {
        let attempts = 0;
        await amendOp(d.store, op, (cur) => {
          attempts = (cur.attempts ?? 0) + 1;
          return { ...cur, attempts };
        });
        if (attempts < FAILING_ATTEMPTS) return { kind: 'retry' };
        skipped.add(rowKey(op));
        stuck = true;
      }
    } finally {
      if (op.table === 'folders' || op.table === 'workspaces') folders = null;
      d.setBusy(undefined);
      await d.onChange();
    }
  }
}
