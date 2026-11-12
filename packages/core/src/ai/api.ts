import { getClient } from '../auth';
import { ApiError } from '../request';
import { toTsQuery } from '../search/query';
import type { SearchKind, SearchOptions, SearchResult } from '../search';
import { meaningQuery } from './meaningQuery';
import type { AiSearchAnswer, AiSettings, AiStatus } from './types';

const DEFAULT_LIMIT = 20;

interface Row {
  kind: SearchKind;
  id: string;
  title: string;
  snippet: string;
  updated_at: string;
  pinned: boolean;
  tags: string[] | null;
  rank: number;
}

const toResult = (r: Row): SearchResult => ({
  kind: r.kind,
  id: r.id,
  title: r.title,
  snippet: r.snippet,
  updatedAt: r.updated_at,
  pinned: r.pinned,
  tags: r.tags ?? [],
  rank: r.rank,
});

interface Thrown {
  message?: string;
  /** supabase-js: the Response of a non-2xx answer. A failed fetch has the original error here. */
  context?: unknown;
}

/** status 0 is a request that never reached the server, like everywhere in core. */
async function toApiError(error: Thrown): Promise<ApiError> {
  const response = error.context as { status?: unknown; json?: () => Promise<unknown> } | undefined;
  const status = typeof response?.status === 'number' ? response.status : 0;
  if (status === 0) return new ApiError(error.message ?? 'Network error', 0, '');
  let code = '';
  try {
    const body = (await response?.json?.()) as { error?: unknown } | null;
    if (typeof body?.error === 'string') code = body.error;
  } catch {
    // an answer without a JSON body still has its status
  }
  if (status === 503) code = 'ollama_unreachable';
  return new ApiError(error.message ?? `Request failed (${status})`, status, code);
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getClient().functions.invoke('ai', { body });
  if (error) throw await toApiError(error as Thrown);
  return data as T;
}

export const aiStatus = (): Promise<AiStatus> => call({ op: 'status' });

export const aiEmbed = (
  kind: SearchKind,
  id: string,
): Promise<{ chunks: number; skipped: boolean }> => call({ op: 'embed', kind, id });

/** Embeds up to `limit` stale rows; `remaining` is what is still waiting. */
export const aiCatchup = (limit?: number): Promise<{ embedded: number; remaining: number }> =>
  call({ op: 'catchup', ...(limit === undefined ? {} : { limit }) });

/** Starts loading the search model so the next search needs no cold load. Never 503. */
export const aiWarm = (): Promise<unknown> => call({ op: 'warm' });

/** Words and meaning in one query. Never 503: with Ollama down it answers with words only. */
export async function aiSearch(
  query: string,
  options: SearchOptions = {},
): Promise<AiSearchAnswer> {
  const answer = await call<{ meaning: boolean; results: Row[] }>({
    op: 'search',
    q: meaningQuery(query),
    tsq: toTsQuery(query) ?? '',
    lim: options.limit ?? DEFAULT_LIMIT,
  });
  return { meaning: answer.meaning, results: answer.results.map(toResult) };
}

export async function aiSaveSettings(patch: Partial<AiSettings>): Promise<AiSettings> {
  const { settings } = await call<{ settings: AiSettings }>({ op: 'settings', ...patch });
  return settings;
}
