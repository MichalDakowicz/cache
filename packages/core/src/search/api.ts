import { getClient } from '../auth';
import { ApiError } from '../request';
import { FolderSearchUnavailable } from './folderSearchError';
import { searchTerms, toTsQuery } from './query';
import { byRelevance, toResult, type SearchRow } from './rank';
import type { SearchKind, SearchOptions, SearchResult } from './types';

const DEFAULT_LIMIT = 20;
/** Postgres undefined_function, and PostgREST's "not in the schema cache". */
const MISSING_FUNCTION = new Set(['42883', 'PGRST202']);

interface RpcRow {
  kind: SearchKind;
  id: string;
  title: string;
  snippet: string;
  updated_at: string;
  pinned: boolean;
  tags: string[] | null;
  rank: number;
}

function fromRpc(row: RpcRow): SearchResult {
  return {
    kind: row.kind,
    id: row.id,
    title: row.title,
    snippet: row.snippet,
    updatedAt: row.updated_at,
    pinned: row.pinned,
    tags: row.tags ?? [],
    rank: row.rank,
  };
}

const COLUMNS = {
  note: 'id, title, body, updated_at, pinned, note_tags(tags(name))',
  doc: 'id, title, body, updated_at, doc_tags(tags(name))',
} as const;

/** status 0: the request never reached the server, which callers treat as offline. */
const failure = (error: { message: string; code?: string }, status: number | undefined) =>
  new ApiError(error.message, status ?? 0, error.code ?? '');

async function searchTable(
  kind: SearchKind,
  tsQuery: string,
  terms: string[],
  limit: number,
  workspace: string | null,
): Promise<SearchResult[]> {
  const found = getClient()
    .from(kind === 'note' ? 'notes' : 'docs')
    .select(COLUMNS[kind])
    .is('trashed_at', null)
    .textSearch('fts', tsQuery, { config: 'simple' });
  const { data, error, status } = await (workspace ? found.eq('workspace_id', workspace) : found)
    .order('updated_at', { ascending: false })
    .limit(limit * 3);
  if (error) throw failure(error, status);
  return ((data ?? []) as unknown as SearchRow[]).map((row) => toResult(kind, row, terms));
}

/** Before the search_all migration is applied: rank on this device from plain table reads. */
async function searchOnDevice(
  tsQuery: string,
  query: string,
  limit: number,
  workspace: string | null,
) {
  const terms = searchTerms(query);
  const found = await Promise.all(
    (['note', 'doc'] as const).map((kind) => searchTable(kind, tsQuery, terms, limit, workspace)),
  );
  return found.flat().sort(byRelevance).slice(0, limit);
}

/**
 * Full-text search over notes and docs (not trashed). Archived notes still match.
 * Vault and env names are ciphertext here and are never part of this.
 */
export async function searchAll(
  query: string,
  options: SearchOptions = {},
): Promise<SearchResult[]> {
  const tsQuery = toTsQuery(query);
  if (!tsQuery) return [];
  const limit = options.limit ?? DEFAULT_LIMIT;
  const workspace = options.workspace ?? null;
  const { data, error, status } = await getClient().rpc('search_all', {
    q: tsQuery,
    lim: limit,
    ...(workspace ? { p_workspace: workspace } : {}),
    ...(options.folder ? { p_folder: options.folder } : {}),
  });
  if (!error) return ((data ?? []) as RpcRow[]).map(fromRpc);
  if (options.folder && (MISSING_FUNCTION.has(error.code) || status === 404)) {
    throw new FolderSearchUnavailable(error.message, status ?? 0, error.code ?? '');
  }
  if (MISSING_FUNCTION.has(error.code)) return searchOnDevice(tsQuery, query, limit, workspace);
  throw failure(error, status);
}
