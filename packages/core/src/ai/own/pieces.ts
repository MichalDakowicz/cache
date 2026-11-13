import { matchesQuery } from '../../search/local';
import { searchTerms } from '../../search/query';
import { scoreRow } from '../../search/rank';
import type { PieceRecord } from '../../sync/pieceStore';
import type { SyncTable } from '../../sync/types';
import { ownCopy } from './copy';
import { QUERY_EMBED_MS } from './embedQuery';
import { closest, fuse } from './fuse';
import { gather, keyOf, withDistance } from './gather';

const MAX_PIECES = 24;
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

export interface LocalPiece {
  table: SyncTable;
  id: string;
  chunk: number;
  title: string;
  heading: string;
  content: string;
  /** Cosine distance to the question; null when the piece was not scored by meaning. */
  distance: number | null;
  score: number;
}

export interface LocalPiecesOptions {
  limit: number;
  /** A note or doc the question is about: all its pieces come first. */
  aboutId?: { table: SyncTable; id: string };
  /** How long the question may take to be embedded (default: Ctrl K's budget). */
  embedMs?: number;
  signal?: AbortSignal;
}

const pieceKey = (p: PieceRecord): string => `${p.table}:${p.id}:${p.chunk}`;
const byPlace = (a: PieceRecord, b: PieceRecord): number =>
  a.id.localeCompare(b.id) || a.chunk - b.chunk;

/**
 * The best pieces of the local copy for a question, ranked as the server's `ai_pieces` does:
 * words and meaning fused by rank. Meaning is left out when this computer's Ollama cannot embed
 * the question in time. Items kept out of AI or in the trash never appear.
 */
export async function localPieces(query: string, opts: LocalPiecesOptions): Promise<LocalPiece[]> {
  const copy = await ownCopy();
  if (!copy) return [];
  const g = await gather(copy, query, opts.embedMs ?? QUERY_EMBED_MS, opts.signal);
  const title = (p: PieceRecord) => text(g.live.get(keyOf(p.table, p.id))?.title);
  const terms = searchTerms(query);
  const words = g.pieces
    .filter((p) => matchesQuery(query, title(p), `${p.heading}\n${p.content}`))
    .map((p) => ({
      p,
      rank: scoreRow(
        { id: p.id, title: title(p), body: `${p.heading}\n${p.content}`, updated_at: '' },
        terms,
      ),
    }))
    .sort((a, b) => b.rank - a.rank || byPlace(a.p, b.p))
    .map((x) => x.p);
  const scored = withDistance(g).sort((a, b) => byPlace(a.p, b.p));
  const distances = new Map(scored.map((s) => [pieceKey(s.p), s.distance]));
  const score = new Map(
    fuse(
      words.map(pieceKey),
      closest(scored).map((s) => pieceKey(s.p)),
    ).map((f) => [f.key, f.score]),
  );
  const about = opts.aboutId ? keyOf(opts.aboutId.table, opts.aboutId.id) : null;
  const isAbout = (p: PieceRecord) => about !== null && keyOf(p.table, p.id) === about;
  return g.pieces
    .filter((p) => score.has(pieceKey(p)) || isAbout(p))
    .sort(
      (a, b) =>
        Number(isAbout(b)) - Number(isAbout(a)) ||
        (score.get(pieceKey(b)) ?? 0) - (score.get(pieceKey(a)) ?? 0) ||
        byPlace(a, b),
    )
    .slice(0, Math.min(Math.max(opts.limit, 0), MAX_PIECES))
    .map((p) => ({
      table: p.table,
      id: p.id,
      chunk: p.chunk,
      title: title(p),
      heading: p.heading,
      content: p.content,
      distance: distances.get(pieceKey(p)) ?? null,
      score: score.get(pieceKey(p)) ?? 0,
    }));
}
