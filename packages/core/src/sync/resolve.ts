import { rederive } from './content';
import type { BodyBase } from './lastOwn';
import type { LocalStore } from './localStore';
import { merge3 } from './merge3';
import type { ConflictResolution, SyncConflict, SyncTable } from './types';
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
  const merged =
    typeof choice === 'object'
      ? choice.body
      : merge3(conflict.base ?? '', String(newest.body), conflict.theirs).text;
  return rederive(table, typed, merged, false, conflict.base);
}

export interface ResolveOwn {
  origin: string;
  setBase: (base: BodyBase) => Promise<void>;
}

/**
 * Applies the owner's choice (or the text picked change by change) to a parked edit and returns the text the editor must show now (null
 * when the row is gone). What was typed since the clash is read from the queue: the conflict record
 * only holds the text of the moment. The parked edit and every later edit of the row become one op,
 * based on the version it clashed with, so the next push is accepted (or parks again if the row
 * moved on once more). Their other columns (pin, tint, archive, trash) were never in dispute and
 * are kept whatever the choice; the reminder follows the text, so 'theirs' takes the server's.
 * The swap is one store step: a crash leaves either the old ops or the new one, never neither.
 */
export async function resolveConflict(
  store: LocalStore,
  table: SyncTable,
  id: string,
  choice: ConflictResolution,
  own: ResolveOwn,
): Promise<string | null> {
  const conflict = (await store.getConflicts()).find((c) => c.table === table && c.id === id);
  const queue = await store.getQueue();
  const row = (o: { table: SyncTable; id: string }) => o.table === table && o.id === id;
  const parked = queue.find((o) => row(o) && o.state === 'parked-conflict');
  if (conflict && parked) {
    const folded = queue.filter((o) => row(o) && o.kind === 'update' && o.seq >= parked.seq);
    const newest = [...folded].reverse().find((o) => typeof o.patch.body === 'string') ?? parked;
    const all: Patch = Object.assign({}, ...folded.map((o) => o.patch));

    const patch = pick(all, (k) => !TEXT_COLUMNS.includes(k) && k !== 'remind_at');
    if (choice !== 'theirs') {
      Object.assign(
        patch,
        chosenText(
          table,
          newest.patch,
          pick(all, (k) => k === 'remind_at'),
          conflict,
          choice,
        ),
      );
    }
    await store.replaceOps(
      folded.map((o) => o.seq),
      Object.keys(patch).length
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
    );
    // The editor now builds on the server's version either way: it shows theirs, or our text on
    // top of theirs (which the queued op carries, and settle replaces this when it lands).
    await own.setBase({ updatedAt: conflict.theirsUpdatedAt, body: conflict.theirs });
  }
  await store.removeConflict(table, id);
  return visibleBody(store, table, id);
}
