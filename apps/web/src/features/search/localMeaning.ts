import {
  QUERY_EMBED_MS,
  SIDE_LIMIT,
  embedQuery,
  localSearchItems,
  readOwnOllama,
} from '@cache/core';
import { searchHere } from './localIndex';
import type { LocalAnswer } from '@cache/core';

/**
 * The palette's results while the server is away: exact words over the local copy, fused with
 * meaning when this computer's Ollama is set up and answers in time. Otherwise just the words.
 */
export async function searchHereByMeaning(
  query: string,
  limit: number,
  workspace: string | null = null,
  folder: string | null = null,
): Promise<LocalAnswer> {
  const own = readOwnOllama();
  if (!own.on || !own.searchModel) return searchHere(query, limit, workspace, folder);
  const words = await searchHere(query, SIDE_LIMIT, workspace, folder);
  const { results, meaning } = await localSearchItems(query, limit, words, {
    scope: workspace,
    folder,
  });
  return { results, meaning };
}

/** Loads the search model on this computer so the first offline query is not a cold start. */
export function warmOwnSearch(): void {
  if (readOwnOllama().on) void embedQuery('warm', QUERY_EMBED_MS * 5);
}
