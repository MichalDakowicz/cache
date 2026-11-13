import type { PieceRecord } from '../../sync/pieceStore';
import type { SyncTable, ViewRow } from '../../sync/types';
import { loadVectors } from './cache';
import { canonicalModel } from './client';
import type { OwnCopy } from './copy';
import { embedQuery } from './embedQuery';
import { readOwnOllama } from './settings';
import { cosineDistance } from './vectors';

export const keyOf = (table: SyncTable, id: string): string => `${table}:${id}`;

export interface Gathered {
  /** Rows AI may read: not in the trash, not kept out. Checked now, so a flag that just flipped counts. */
  live: Map<string, ViewRow>;
  /** Pieces of those rows made by the search model this device is set to. */
  pieces: PieceRecord[];
  /** The question as a unit vector; null when meaning could not be used. */
  qvec: Float32Array | null;
  rows: Record<SyncTable, ViewRow[]>;
}

export async function gather(
  copy: OwnCopy,
  query: string,
  embedMs: number,
  signal: AbortSignal | undefined,
): Promise<Gathered> {
  const [notes, docs, vectors] = await Promise.all([
    copy.rows('notes'),
    copy.rows('docs'),
    loadVectors(copy.store),
  ]);
  const live = new Map<string, ViewRow>();
  for (const [table, rows] of [
    ['notes', notes],
    ['docs', docs],
  ] as const) {
    for (const r of rows) {
      if (r.trashed_at == null && r.ai_excluded !== true) live.set(keyOf(table, r.id), r);
    }
  }
  const model = canonicalModel(readOwnOllama().searchModel ?? '');
  const pieces = vectors.pieces.filter((p) => {
    const k = keyOf(p.table, p.id);
    return live.has(k) && vectors.items.get(k)?.model === model;
  });
  const qvec = pieces.length ? await embedQuery(query, embedMs, signal) : null;
  return { live, pieces, qvec, rows: { notes, docs } };
}

/** Every piece with its distance to the question; empty without a question vector. */
export function withDistance(g: Gathered): { p: PieceRecord; distance: number }[] {
  const q = g.qvec;
  return q ? g.pieces.map((p) => ({ p, distance: cosineDistance(q, p.vector) })) : [];
}
