import { anySignal } from '../../platform/abort';
import { meaningQuery } from '../meaningQuery';
import { canonicalModel, ownEmbed } from './client';
import { readOwnOllama } from './settings';
import { OWN_EMBED_DIMS, normalise } from './vectors';

/** The same budget the server gives the meaning half of Ctrl K. */
export const QUERY_EMBED_MS = 800;
/** ... and the one it gives a question to Ask, Research and Find. */
export const ASK_EMBED_MS = 3000;
/** The server embeds this many characters of a question (`EMBED_CHARS` in the `ai` function). */
const ASK_CHARS = 1000;

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** embeddinggemma's query format; the server's `queryText` (supabase/functions/ai/chunk.ts) is the same. */
export const queryInput = (q: string): string =>
  `task: search result | query: ${q.replace(LONE_SURROGATE, '')}`;

/** `palette`: Ctrl K's cleaned-up query. `ask`: the question as the server embeds it, uncleaned. */
export type QueryKind = 'palette' | 'ask';

const textFor = (query: string, kind: QueryKind): string =>
  kind === 'ask' ? (query.trim() ? query.slice(0, ASK_CHARS) : '') : meaningQuery(query);

/**
 * The query as a unit vector made by this computer's Ollama, or null: the setting is off, the
 * query has nothing to look up by meaning (a palette query may exclude a word), Ollama is away or
 * too slow, or it answered with a vector of another size than the search model's.
 */
export async function embedQuery(
  query: string,
  ms: number,
  signal?: AbortSignal,
  kind: QueryKind = 'palette',
): Promise<Float32Array | null> {
  const own = readOwnOllama();
  const text = textFor(query, kind);
  if (!own.on || !own.searchModel || !text) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const vectors = await ownEmbed(
      own.url,
      canonicalModel(own.searchModel),
      [queryInput(text)],
      signal ? anySignal([signal, ctl.signal]) : ctl.signal,
    );
    const first = vectors?.[0];
    return first?.length === OWN_EMBED_DIMS ? normalise(Float32Array.from(first)) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
