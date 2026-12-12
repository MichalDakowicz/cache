import type { PieceItem, PieceRecord, PieceStore } from '../../sync/pieceStore';
import type { ContentTable } from '../../sync/types';
import { keyOf } from './gather';
import { OWN_EMBED_DIMS, normalise, parseVector } from './vectors';

/** One line of the server's `embeddings` table, without the text or the vector. */
export interface RemoteLight {
  table: ContentTable;
  id: string;
  chunk: number;
  hash: string;
}

export interface RemoteFull extends RemoteLight {
  heading: string;
  content: string;
  /** pgvector's text form. */
  vector: unknown;
}

export interface VectorRemote {
  /** Every piece the server holds for the model. */
  list(model: string, signal?: AbortSignal): Promise<RemoteLight[]>;
  /** The whole pieces of some items of one table. */
  fetch(
    table: ContentTable,
    ids: string[],
    model: string,
    signal?: AbortSignal,
  ): Promise<RemoteFull[]>;
}

export interface Plan {
  /** Items to download, with how many pieces the server has for each. */
  fetch: { table: ContentTable; id: string; pieces: number }[];
  /** Local items to forget. */
  drop: { table: ContentTable; id: string }[];
  /** Items the device has up to date already. */
  ready: number;
}

/**
 * What a run has to do: keep the items that match the server (same source hash and model, same
 * number of pieces), download the ones that changed or are missing, and drop every local item the
 * server no longer has or that may not be kept (trashed, kept out, unknown to this copy).
 */
export function planSync(
  remote: RemoteLight[],
  local: PieceItem[],
  model: string,
  eligible: Set<string>,
): Plan {
  const items = new Map<
    string,
    { table: ContentTable; id: string; hash: string; pieces: number }
  >();
  for (const r of remote) {
    const key = keyOf(r.table, r.id);
    if (!eligible.has(key)) continue;
    const seen = items.get(key);
    if (seen) seen.pieces += 1;
    else items.set(key, { table: r.table, id: r.id, hash: r.hash, pieces: 1 });
  }
  const have = new Map(local.map((i) => [keyOf(i.table, i.id), i]));
  const plan: Plan = { fetch: [], drop: [], ready: 0 };
  for (const [key, item] of items) {
    const mine = have.get(key);
    if (mine && mine.hash === item.hash && mine.model === model && mine.pieces === item.pieces) {
      plan.ready += 1;
    } else plan.fetch.push({ table: item.table, id: item.id, pieces: item.pieces });
  }
  for (const [key, item] of have) {
    if (!items.has(key)) plan.drop.push({ table: item.table, id: item.id });
  }
  return plan;
}

const BATCH_IDS = 50;
const BATCH_PIECES = 300;

/** Groups items into requests of at most 50 ids and about 300 pieces, one table per request. */
export function batches(fetch: Plan['fetch']): { table: ContentTable; ids: string[] }[] {
  const out: { table: ContentTable; ids: string[] }[] = [];
  for (const table of ['notes', 'docs'] as const) {
    let ids: string[] = [];
    let pieces = 0;
    for (const item of fetch.filter((f) => f.table === table)) {
      if (ids.length && (ids.length >= BATCH_IDS || pieces + item.pieces > BATCH_PIECES)) {
        out.push({ table, ids });
        ids = [];
        pieces = 0;
      }
      ids.push(item.id);
      pieces += item.pieces;
    }
    if (ids.length) out.push({ table, ids });
  }
  return out;
}

export interface SyncDeps {
  store: Pick<PieceStore, 'getPieceItems' | 'writePieces'>;
  remote: VectorRemote;
  model: string;
  /** The notes and docs that may have vectors, read now. Called again before each write. */
  eligible: () => Promise<Set<string>>;
  /** After anything was written or dropped. */
  changed: () => Promise<void>;
  /** `done` of `total` items ready, as the run goes. */
  progress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

export interface SyncResult {
  fetched: number;
  dropped: number;
}

function toRecords(table: ContentTable, rows: RemoteFull[]): PieceRecord[] {
  return rows.flatMap((r): PieceRecord[] => {
    const raw = parseVector(r.vector);
    return raw && raw.length === OWN_EMBED_DIMS
      ? [
          {
            table,
            id: r.id,
            chunk: r.chunk,
            heading: r.heading,
            content: r.content,
            vector: normalise(raw),
          },
        ]
      : [];
  });
}

/** One pass: forget what may not stay, then download what is new or changed. Never logs a row. */
export async function syncVectors(deps: SyncDeps): Promise<SyncResult> {
  const { store, remote, model, signal } = deps;
  const [light, local, eligible] = await Promise.all([
    remote.list(model, signal),
    store.getPieceItems(),
    deps.eligible(),
  ]);
  const plan = planSync(light, local, model, eligible);
  let dropped = 0;
  for (const d of plan.drop) {
    await store.writePieces(d.table, d.id, null, []);
    dropped += 1;
  }
  if (dropped) await deps.changed();
  const total = plan.ready + plan.fetch.length;
  let done = plan.ready;
  let fetched = 0;
  deps.progress?.(done, total);
  for (const batch of batches(plan.fetch)) {
    if (signal?.aborted) break;
    const rows = await remote.fetch(batch.table, batch.ids, model, signal);
    // a note kept out or trashed while this was downloading must not be written
    const stillEligible = await deps.eligible();
    for (const id of batch.ids) {
      if (signal?.aborted) break;
      const own = rows.filter((r) => r.id === id);
      const pieces = toRecords(batch.table, own);
      if (!pieces.length || !stillEligible.has(keyOf(batch.table, id))) continue;
      const hash = own[0]?.hash ?? '';
      await store.writePieces(
        batch.table,
        id,
        { table: batch.table, id, hash, model, pieces: pieces.length },
        pieces,
      );
      fetched += 1;
      done += 1;
      deps.progress?.(done, total);
    }
    await deps.changed();
  }
  return { fetched, dropped };
}
