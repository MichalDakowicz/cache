import { chunkText, type Piece } from '../../../../../supabase/functions/ai/chunk';

interface Entry {
  title: string;
  body: string;
  hash?: string;
  pieces?: Piece[];
}

const held = new Map<string, Entry>();

/** The entry for this exact text; text that changed gets a fresh one. */
function entry(key: string, title: string, body: string): Entry {
  const e = held.get(key);
  if (e && e.title === title && e.body === body) return e;
  const next: Entry = { title, body };
  held.set(key, next);
  return next;
}

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The server's `ai_source_hash`: sha256 of title, unit separator, body (UTF-8), as hex. */
export async function sourceHash(key: string, title: string, body: string): Promise<string> {
  const e = entry(key, title, body);
  e.hash ??= hex(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${title}\u001f${body}`)),
  );
  return e.hash;
}

/** The pieces the server would make of this text, made once per exact text. */
export function chunksOf(key: string, title: string, body: string): Piece[] {
  const e = entry(key, title, body);
  e.pieces ??= chunkText(title, body);
  return e.pieces;
}

/** Forgets what no longer exists in the copy. */
export function keepChunks(keys: Set<string>): void {
  for (const k of held.keys()) if (!keys.has(k)) held.delete(k);
}

export const chunkCacheSize = (): number => held.size;

export function forgetChunks(): void {
  held.clear();
}
