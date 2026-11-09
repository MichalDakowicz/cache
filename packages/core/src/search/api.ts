import { getClient } from '../auth';
import { searchTerms, toTsQuery } from './query';
import { byRelevance, toResult, type SearchRow } from './rank';
import type { SearchKind, SearchOptions, SearchResult } from './types';

const DEFAULT_LIMIT = 20;
const TABLES = { note: 'notes', doc: 'docs' } as const;

async function searchTable(
  table: 'notes' | 'docs',
  kind: SearchKind,
  tsQuery: string,
  terms: string[],
  limit: number,
): Promise<SearchResult[]> {
  const { data, error } = await getClient()
    .from(table)
    .select('id, title, body, updated_at')
    .is('trashed_at', null)
    .textSearch('fts', tsQuery, { config: 'simple' })
    .order('updated_at', { ascending: false })
    .limit(limit * 3);
  if (error) throw new Error(error.message);
  return ((data ?? []) as SearchRow[]).map((row) => toResult(kind, row, terms));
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
  const terms = searchTerms(query);
  const kinds = options.kinds ?? ['note', 'doc'];
  const found = await Promise.all(
    kinds.map((kind) => searchTable(TABLES[kind], kind, tsQuery, terms, limit)),
  );
  return found.flat().sort(byRelevance).slice(0, limit);
}
