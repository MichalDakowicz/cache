import { useEffect, useState } from 'react';
import { searchAll, type SearchResult } from '@cache/core';

export const SEARCH_DEBOUNCE_MS = 150;

/**
 * Notes matching the query, fetched once typing pauses. The previous results stay while the
 * next ones load so the list does not flash; failures show nothing.
 */
export function useSearch(query: string, active: boolean): SearchResult[] {
  const [results, setResults] = useState<SearchResult[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (!active || !q) {
      setResults([]);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      searchAll(q, { kinds: ['note'], limit: 8 }).then(
        (found) => !stale && setResults(found),
        () => !stale && setResults([]),
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, active]);

  return results;
}
