import { getClient } from '../auth';
import { toApiError, type Thrown } from './error';
import { toTsQuery } from '../search/query';
import type { SearchKind, SearchOptions, SearchResult } from '../search';
import { meaningQuery } from './meaningQuery';
import { rememberSearchModel } from './own/settings';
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

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getClient().functions.invoke('ai', { body });
  if (error) throw await toApiError(error as Thrown);
  return data as T;
}

/** Also remembers the search model on this device: the vectors it syncs down are made by it. */
export async function aiStatus(): Promise<AiStatus> {
  const status = await call<AiStatus>({ op: 'status' });
  if (status.settings?.searchModel) rememberSearchModel(status.settings.searchModel);
  return status;
}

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
    ...(options.workspace ? { workspace: options.workspace } : {}),
    ...(options.folder ? { folder: options.folder } : {}),
  });
  return { meaning: answer.meaning, results: answer.results.map(toResult) };
}

export async function aiSaveSettings(patch: Partial<AiSettings>): Promise<AiSettings> {
  const { settings } = await call<{ settings: AiSettings }>({ op: 'settings', ...patch });
  return settings;
}
