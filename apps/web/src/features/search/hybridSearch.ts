import { ApiError, aiSearch, isNetworkError, searchAll, type SearchResult } from '@cache/core';

interface Sources {
  meaning: (q: string, limit: number) => Promise<SearchResult[]>;
  words: (q: string, limit: number) => Promise<SearchResult[]>;
}

/** The ai function itself failed, is not deployed or refused the shape of the query (400): plain word search can still answer. */
const functionTrouble = (e: unknown): boolean =>
  isNetworkError(e) ||
  (e instanceof ApiError && (e.status >= 500 || e.status === 404 || e.status === 400));

const live: Sources = {
  meaning: async (q, limit) => (await aiSearch(q, { limit })).results,
  words: (q, limit) => searchAll(q, { limit }),
};

/**
 * One query for words and meaning through the ai function (it gives the meaning part ~800 ms and
 * answers with words only after that). If the function cannot be reached, today's word search runs.
 */
export async function hybridSearch(
  query: string,
  limit: number,
  sources: Sources = live,
): Promise<SearchResult[]> {
  try {
    return await sources.meaning(query, limit);
  } catch (e) {
    if (!functionTrouble(e)) throw e;
    return sources.words(query, limit);
  }
}
