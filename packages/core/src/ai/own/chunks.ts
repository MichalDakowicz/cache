import { chunkText, type Piece } from '../../../../../supabase/functions/ai/chunk';
import { stripImageTokens } from '../../images/tokens';

interface Entry {
  title: string;
  body: string;
  hash?: string;
  pieces?: Piece[];
}

type Held = Map<string, Entry>;

let held: Held = new Map();
let owner: unknown = null;

/** The entry for this exact text; text that changed gets a fresh one. */
function entry(map: Held, key: string, title: string, body: string): Entry {
  const e = map.get(key);
  if (e && e.title === title && e.body === body) return e;
  const next: Entry = { title, body };
  map.set(key, next);
  return next;
}

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hashIn(map: Held, key: string, title: string, body: string): Promise<string> {
  const e = entry(map, key, title, body);
  e.hash ??= hex(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${title}${body}`)),
  );
  return e.hash;
}

function piecesIn(map: Held, key: string, title: string, body: string): Piece[] {
  const e = entry(map, key, title, body);
  // the same pieces the server makes (supabase/functions/ai/indexing.ts)
  e.pieces ??= chunkText(title, stripImageTokens(body));
  return e.pieces;
}

function keepIn(map: Held, keys: Set<string>): void {
  for (const k of map.keys()) if (!keys.has(k)) map.delete(k);
}

/** The server's `ai_source_hash`: sha256 of title, unit separator, body (UTF-8), as hex. */
export const sourceHash = (key: string, title: string, body: string): Promise<string> =>
  hashIn(held, key, title, body);

/** The pieces the server would make of this text, made once per exact text. */
export const chunksOf = (key: string, title: string, body: string): Piece[] =>
  piecesIn(held, key, title, body);

/** Forgets what no longer exists in the copy. */
export const keepChunks = (keys: Set<string>): void => keepIn(held, keys);

export interface ChunkScope {
  hash: (key: string, title: string, body: string) => Promise<string>;
  pieces: (key: string, title: string, body: string) => Piece[];
  keep: (keys: Set<string>) => void;
}

/**
 * The cache for one local copy. A wipe replaces it, so a read already under way keeps filling the
 * old one, which nothing refers to any more, instead of the new one.
 */
export function chunkScope(store: unknown): ChunkScope {
  if (owner !== store) {
    held = new Map();
    owner = store;
  }
  const map = held;
  return {
    hash: (key, title, body) => hashIn(map, key, title, body),
    pieces: (key, title, body) => piecesIn(map, key, title, body),
    keep: (keys) => keepIn(map, keys),
  };
}

export const chunkCacheSize = (): number => held.size;

export function forgetChunks(): void {
  held = new Map();
  owner = null;
}
