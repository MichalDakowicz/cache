import { meaningQuery } from '../meaningQuery';
import { canonicalModel, ownEmbed } from './client';
import { readOwnOllama } from './settings';
import { normalise } from './vectors';

/** The same budget the server gives the meaning half of Ctrl K. */
export const QUERY_EMBED_MS = 800;

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** embeddinggemma's query format; the server's `queryText` (supabase/functions/ai/chunk.ts) is the same. */
export const queryInput = (q: string): string =>
  `task: search result | query: ${q.replace(LONE_SURROGATE, '')}`;

/**
 * The query as a unit vector made by this computer's Ollama, or null: the setting is off, the
 * query has nothing to look up by meaning (or excludes a word), or Ollama is away or too slow.
 */
export async function embedQuery(
  query: string,
  ms: number,
  signal?: AbortSignal,
): Promise<Float32Array | null> {
  const own = readOwnOllama();
  const text = meaningQuery(query);
  if (!own.on || !own.searchModel || !text) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const vectors = await ownEmbed(
      own.url,
      canonicalModel(own.searchModel),
      [queryInput(text)],
      signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal,
    );
    const first = vectors?.[0];
    return first && first.length > 0 ? normalise(Float32Array.from(first)) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
