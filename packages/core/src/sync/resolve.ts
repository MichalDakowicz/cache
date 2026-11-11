import { rederive, withDerived } from './content';
import type { BodyBase } from './lastOwn';
import type { LocalStore } from './localStore';
import { merge3 } from './merge3';
import type { ConflictResolution, QueuedOp, SyncConflict, SyncTable } from './types';
import { applyQueue } from './view';

type Patch = Record<string, unknown>;

const TEXT_COLUMNS = ['body', 'title', 'kind'];
const pick = (patch: Patch, keep: (key: string) => boolean): Patch =>
  Object.fromEntries(Object.entries(patch).filter(([k]) => keep(k)));

async function visibleBody(store: LocalStore, table: SyncTable, id: string) {
  const snap = await store.getRow(table, id);
  const view = applyQueue(snap ? [snap] : [], await store.getQueue(), table);
  const body = view.find((r) => r.id === id)?.body;
  return typeof body === 'string' ? body : null;
}

/** The text a choice leaves: the shown text (or the typing on top of it), or the line merge. */
function chosenBody(newest: Patch, conflict: SyncConflict, choice: ConflictResolution): string {
  const typed = String(newest.body);
  if (typeof choice !== 'object') return merge3(conflict.base ?? '', typed, conflict.theirs).text;
  return choice.from !== undefined && typed !== choice.from ? typed : choice.body;
}

/** The text columns of the newest typed version, resolved by the choice; the reminder follows the text. */
function chosenText(
  table: SyncTable,
  newest: Patch,
  remind: Patch,
  conflict: SyncConflict,
  choice: ConflictResolution,
): Patch {
  const typed = { ...pick(newest, (k) => TEXT_COLUMNS.includes(k)), ...remind };
  if (choice === 'mine') return typed;
  return rederive(table, typed, chosenBody(newest, conflict, choice), false, conflict.base);
}

/** The op that replaces the parked edit and everything typed after it; null when nothing is left to send. */
function resolvedOp(
  queue: QueuedOp[],
  conflict: SyncConflict,
  choice: ConflictResolution,
  own: ResolveOwn,
): { remove: number[]; op: Omit<QueuedOp, 'seq'> | null } | null {
  const { table, id } = conflict;
  const row = (o: QueuedOp) => o.table === table && o.id === id;
  const parked = queue.find((o) => row(o) && o.state === 'parked-conflict');
  if (!parked) return null;
  const folded = queue.filter((o) => row(o) && o.kind === 'update' && o.seq >= parked.seq);
  const newest = [...folded].reverse().find((o) => typeof o.patch.body === 'string') ?? parked;
  const all: Patch = Object.assign({}, ...folded.map((o) => o.patch));

  const patch = pick(all, (k) => !TEXT_COLUMNS.includes(k) && k !== 'remind_at');
  if (choice !== 'theirs') {
    const remind = pick(all, (k) => k === 'remind_at');
    Object.assign(patch, chosenText(table, newest.patch, remind, conflict, choice));
  }
  return {
    remove: folded.map((o) => o.seq),
    op: Object.keys(patch).length
      ? {
          table,
          id,
          kind: 'update',
          patch,
          baseUpdatedAt: conflict.theirsUpdatedAt,
          baseBody: 'body' in patch ? conflict.theirs : null,
          at: newest.at,
          origin: own.origin,
          ...(folded.some((o) => o.madeOffline) && { madeOffline: true }),
        }
      : null,
  };
}

export interface ResolveOwn {
  origin: string;
  setBase: (base: BodyBase) => Promise<void>;
}

/**
 * The edit to queue when the conflict record is all that is left of this computer's text (its
 * parked op is gone): the chosen text as an ordinary update on the server's version. Choosing
 * the server's text needs none.
 */
function orphanOp(
  table: SyncTable,
  conflict: SyncConflict,
  choice: ConflictResolution,
  own: ResolveOwn,
): Omit<QueuedOp, 'seq'> | null {
  let body: string;
  if (typeof choice === 'object') body = choice.body;
  else if (choice === 'mine') body = conflict.mine;
  else if (choice === 'both')
    body = merge3(conflict.base ?? '', conflict.mine, conflict.theirs).text;
  else return null;
  if (body === conflict.theirs) return null;
  return {
    table,
    id: conflict.id,
    kind: 'update',
    patch: withDerived(table, { body }, false),
    baseUpdatedAt: conflict.theirsUpdatedAt,
    baseBody: conflict.theirs,
    at: conflict.at,
    origin: own.origin,
    ...(conflict.mineOffline && { madeOffline: true }),
  };
}

/**
 * Applies the owner's choice (or the text shown, or picked change by change) to a parked edit and
 * returns the text the editor must show now (null when the row is gone). What was typed since the
 * clash is read from the queue: the conflict record only holds the text of the moment. The parked
 * edit and every later edit of the row become one op, based on the version it clashed with, so the
 * next push is accepted (or parks again if the row moved on once more). Their other columns (pin,
 * tint, archive, trash) were never in dispute and are kept whatever the choice; the reminder
 * follows the text, so 'theirs' takes the server's. A record with no parked op (it was lost) still
 * queues the chosen text, so a choice is never dropped.
 * The queue is read and swapped in one store step, together with the conflict record's removal:
 * typing saved while the choice is applied is either in what is resolved or lands behind it, never
 * dropped, and a crash leaves either the old ops and the conflict or the new op and none.
 */
export async function resolveConflict(
  store: LocalStore,
  table: SyncTable,
  id: string,
  choice: ConflictResolution,
  own: ResolveOwn,
): Promise<string | null> {
  const conflict = (await store.getConflicts()).find((c) => c.table === table && c.id === id);
  if (conflict) {
    await store.mutateQueue((queue) => {
      const resolved = resolvedOp(queue, conflict, choice, own);
      const op = resolved ? resolved.op : orphanOp(table, conflict, choice, own);
      return {
        remove: resolved?.remove ?? [],
        append: op ? [op] : [],
        removeConflict: { table, id },
      };
    });
    // The editor now builds on the server's version either way: it shows theirs, or our text on
    // top of theirs (which the queued op carries, and settle replaces this when it lands).
    await own.setBase({ updatedAt: conflict.theirsUpdatedAt, body: conflict.theirs });
  }
  return visibleBody(store, table, id);
}
