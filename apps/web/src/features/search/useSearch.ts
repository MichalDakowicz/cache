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
 * replaces a newer one. `workspace` narrows it to one workspace (null: all; undefined: "this
 * workspace" is not known yet, so nothing is searched). Results that were found for another scope
 * are never shown: switching the scope empties the list at once.
 */
export function useSearch(
  query: string,
  active: boolean,
  workspace: string | null | undefined,
): Found {
  const [shown, setShown] = useState<{ found: Found; workspace: string | null | undefined }>({
    found: NONE,
    workspace,
  });
  const offline = useSyncStatus().status.offline;

  useEffect(() => {
    if (active && offline) warmOwnSearch();
  }, [active, offline]);

  useEffect(() => {
    const q = query.trim();
    const setFound = (next: Found) => setShown({ found: next, workspace });
    if (!active || !q || workspace === undefined) {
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

  return workspace !== undefined && shown.workspace === workspace ? shown.found : NONE;
}
