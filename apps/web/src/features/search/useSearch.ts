import { useEffect, useState } from 'react';
import { useSyncStatus } from '../sync/useSyncStatus';
import { hybridSearch } from './hybridSearch';
import { searchHereByMeaning, warmOwnSearch } from './localMeaning';
import { NO_FOUND as NONE, searchWithFallback, type SearchFound as Found } from '@cache/core';

export const SEARCH_DEBOUNCE_MS = 150;
const LIMIT = 8;

/**
 * Notes and docs matching the query, fetched once typing pauses; from the local copy when the
 * server cannot be reached, errors or is slow. The previous results stay while the next ones load
 * so the list does not flash; other failures show nothing. An answer for an older query never
 * replaces a newer one. `workspace` narrows it to one workspace (null: all).
 */
export function useSearch(query: string, active: boolean, workspace: string | null): Found {
  const [found, setFound] = useState<Found>(NONE);
  const offline = useSyncStatus().status.offline;

  useEffect(() => {
    if (active && offline) warmOwnSearch();
  }, [active, offline]);

  useEffect(() => {
    const q = query.trim();
    if (!active || !q) {
      setFound(NONE);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      searchWithFallback({
        offline,
        server: () => hybridSearch(q, LIMIT, undefined, workspace),
        local: () => searchHereByMeaning(q, LIMIT, workspace),
      }).then(
        (next) => !stale && setFound(next),
        () => !stale && setFound(NONE),
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, active, offline, workspace]);

  return found;
}
