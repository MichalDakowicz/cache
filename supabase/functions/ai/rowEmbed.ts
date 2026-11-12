// Embedding one note or doc, with every outside part injected so vitest can drive it with a fake
// fetch and a fake database, and this file needs no imports.

export type VectorDeps = {
  /** Raw /api/embed answers, or null when time ran out before the last batch. */
  embed: (texts: string[]) => Promise<unknown[] | null>;
  parse: (payload: unknown, want: number) => number[][] | null;
  expired: () => boolean;
  classify: (expired: boolean, httpStatus: number | null) => 'abandon' | 'down' | 'row';
  batch: number;
};

/** One vector per text; 'abandon' out of time, 'down' Ollama not usable, 'row' this input is bad. */
export type Vectors = { vectors: number[][] } | 'abandon' | 'down' | 'row';

export async function vectorsFor(texts: string[], deps: VectorDeps): Promise<Vectors> {
  try {
    const payloads = await deps.embed(texts);
    if (payloads === null) return 'abandon';
    const vectors: number[][] = [];
    for (const payload of payloads) {
      const part = deps.parse(payload, Math.min(deps.batch, texts.length - vectors.length));
      if (!part) return 'row';
      vectors.push(...part);
    }
    return { vectors };
  } catch (e) {
    const status = (e as { httpStatus?: unknown } | null)?.httpStatus;
    return deps.classify(deps.expired(), typeof status === 'number' ? status : null);
  }
}

export type Source = { title: string; body: string; hash: string; fresh: boolean };
type Piece = { heading: string; content: string };
type Reply = PromiseLike<{ data: unknown; error: unknown }>;
export type Done = { chunks: number; skipped: boolean };

export type RowDeps = {
  rpc: (fn: string, args: Record<string, unknown>) => Reply;
  source: () => Promise<Source | undefined>;
  model: string;
  pieces: (title: string, body: string) => Piece[];
  text: (title: string, piece: Piece) => string;
  literal: (vector: number[]) => string;
  vectors: (texts: string[]) => Promise<Vectors>;
  /** Whether the row started with nearly the whole request budget left. */
  fullBudget: boolean;
};

/**
 * Embeds one row and swaps its stored pieces and mark in one transaction. A row with no text gets
 * a mark and no pieces (skipped). Null when time ran out mid-row: nothing is written, but a row
 * that had the whole budget and still did not finish is counted as a failure so it cannot block
 * older rows for ever. 'failed' (counted) when Ollama answered but this row cannot be embedded.
 * 'down' when Ollama cannot be used.
 */
export async function embedOne(
  kind: 'note' | 'doc',
  id: string,
  d: RowDeps,
): Promise<Done | 'failed' | 'down' | null> {
  const src = await d.source();
  if (!src || src.fresh) return { chunks: 0, skipped: true };

  // A lost count only means one more try later.
  const fail = async () => {
    await d.rpc('ai_mark_failed', { p_kind: kind, p_id: id, p_hash: src.hash });
  };
  const pieces = d.pieces(src.title, src.body);
  let vectors: number[][] = [];
  if (pieces.length > 0) {
    const got = await d.vectors(pieces.map((p) => d.text(src.title, p)));
    if (got === 'down') return 'down';
    if (got === 'abandon') {
      if (d.fullBudget) await fail();
      return null;
    }
    if (got === 'row') {
      await fail();
      return 'failed';
    }
    vectors = got.vectors;
  }
  const chunks = pieces.map((p, i) => ({ ...p, embedding: d.literal(vectors[i]!) }));

  const done = await d.rpc('ai_replace_chunks', {
    p_kind: kind,
    p_id: id,
    p_hash: src.hash,
    p_model: d.model,
    p_chunks: chunks,
  });
  if (done.error) {
    await fail();
    return 'failed';
  }
  return done.data === true && chunks.length > 0
    ? { chunks: chunks.length, skipped: false }
    : { chunks: 0, skipped: true };
}
