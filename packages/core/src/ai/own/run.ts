import { anySignal } from '../../platform/abort';
import { bumpRev } from './cache';
import { canonicalModel } from './client';
import { ownCopy, readEligible } from './copy';
import { createSupabaseVectorRemote } from './remote';
import { readOwnOllama, subscribeOwn } from './settings';
import { syncVectors, type SyncResult, type VectorRemote } from './sync';

let active: AbortController | null = null;
let running: Promise<unknown> = Promise.resolve();

/** Removes every local vector now (the setting was turned off); a sync still writing is stopped first. */
export async function dropLocalVectors(): Promise<void> {
  active?.abort();
  await running;
  const copy = await ownCopy();
  if (!copy || (await copy.store.getPieceItems()).length === 0) return;
  await copy.store.clearPieces();
  await bumpRev(copy.store);
}

// the vectors go the moment the setting is turned off, here or in another tab
subscribeOwn(() => {
  if (!readOwnOllama().on) void dropLocalVectors().catch(() => undefined);
});

/** Forgets the vectors of notes and docs that were trashed or kept out of AI; nothing is downloaded. */
export async function pruneVectors(): Promise<number> {
  const copy = await ownCopy();
  if (!copy || !readOwnOllama().on) return 0;
  const [items, eligible] = await Promise.all([copy.store.getPieceItems(), readEligible(copy)]);
  const gone = items.filter((i) => !eligible.has(`${i.table}:${i.id}`));
  for (const i of gone) await copy.store.writePieces(i.table, i.id, null, []);
  if (gone.length) await bumpRev(copy.store);
  return gone.length;
}

/** How many notes and docs have local vectors for the search model this device is set to. */
export async function countReady(): Promise<number> {
  const copy = await ownCopy();
  const model = canonicalModel(readOwnOllama().searchModel ?? '');
  if (!copy || !model) return 0;
  return (await copy.store.getPieceItems()).filter((i) => i.model === model).length;
}

export interface RunOptions {
  progress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  remote?: VectorRemote;
}

/**
 * Brings the local vectors up to date with the server's: only while the setting is on and the
 * server's search model is known. Resolves null when there was nothing it was allowed to do.
 */
export async function runVectorSync(opts: RunOptions = {}): Promise<SyncResult | null> {
  const own = readOwnOllama();
  const copy = await ownCopy();
  if (!own.on || !own.searchModel || !copy) return null;
  const { store } = copy;
  const ctl = new AbortController();
  active = ctl;
  // a batch that lands after the setting went off would stay for good
  const guarded = {
    getPieceItems: () => store.getPieceItems(),
    writePieces: async (...args: Parameters<typeof store.writePieces>) => {
      if (readOwnOllama().on) await store.writePieces(...args);
    },
  };
  const run = syncVectors({
    store: guarded,
    remote: opts.remote ?? createSupabaseVectorRemote(),
    model: canonicalModel(own.searchModel),
    eligible: () => readEligible(copy),
    changed: () => bumpRev(store),
    signal: opts.signal ? anySignal([opts.signal, ctl.signal]) : ctl.signal,
    ...(opts.progress ? { progress: opts.progress } : {}),
  });
  running = run.catch(() => undefined);
  try {
    return await run;
  } finally {
    if (active === ctl) active = null;
  }
}
