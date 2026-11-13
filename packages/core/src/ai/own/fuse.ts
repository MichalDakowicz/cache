/** The server's hybrid ranking (`search_all` and `ai_pieces`), as pure functions. */

/** A meaning match is kept only when its cosine distance is under this. */
export const MEANING_CUTOFF = 0.68;
/** Reciprocal-rank-fusion constant. */
export const RRF_K = 60;
/** Each side contributes at most this many ranked entries. */
export const SIDE_LIMIT = 50;

const rrf = (pos: number | undefined): number => (pos === undefined ? 0 : 1 / (RRF_K + pos));

export interface Fused {
  key: string;
  score: number;
  /** Position (1-based) in the words list, if it was there. */
  wordPos: number | undefined;
  meaningPos: number | undefined;
}

/**
 * Words and meaning rankings (best first, keys only) fused by RRF. Ties are left to the caller,
 * who knows the secondary order (updated time for items, id and chunk for pieces).
 */
export function fuse(words: string[], meaning: string[]): Fused[] {
  const wordPos = new Map(words.slice(0, SIDE_LIMIT).map((k, i) => [k, i + 1]));
  const meaningPos = new Map(meaning.slice(0, SIDE_LIMIT).map((k, i) => [k, i + 1]));
  return [...new Set([...wordPos.keys(), ...meaningPos.keys()])].map((key) => ({
    key,
    score: rrf(wordPos.get(key)) + rrf(meaningPos.get(key)),
    wordPos: wordPos.get(key),
    meaningPos: meaningPos.get(key),
  }));
}

export interface Scored {
  distance: number;
}

/** Entries under the cutoff, closest first, at most SIDE_LIMIT. */
export const closest = <T extends Scored>(entries: T[]): T[] =>
  entries
    .filter((e) => e.distance < MEANING_CUTOFF)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, SIDE_LIMIT);
