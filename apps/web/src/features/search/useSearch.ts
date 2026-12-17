import { useEffect, useState } from 'react';
import { useSyncStatus } from '../sync/useSyncStatus';
import { hybridSearch } from './hybridSearch';
import { searchHereByMeaning, warmOwnSearch } from './localMeaning';
import {
  NO_FOUND as NONE,
  searchWithFallback,
  type Place,
  type SearchFound as Found,
} from '@cache/core';

export const SEARCH_DEBOUNCE_MS = 150;
const LIMIT = 8;

const keyOf = (place: Place | undefined): string | undefined =>
  place && `${place.workspace ?? ''}|${place.folder ?? ''}`;

/**
 * Notes and docs matching the query, fetched once typing pauses; from the local copy when the
 * server cannot be reached, errors or is slow. The previous results stay while the next ones load
 * so the list does not flash; other failures show nothing. An answer for an older query never
 * replaces a newer one. `place` narrows it to one workspace (workspace null: all) and, with a
 * folder, to that folder and the ones below it; undefined: "this workspace" or "this folder" is
 * not known yet, so nothing is searched. Results that were found for another place are never
 * shown: switching the scope empties the list at once.
 */
export function useSearch(query: string, active: boolean, place: Place | undefined): Found {
  const key = keyOf(place);
  const [shown, setShown] = useState<{ found: Found; key: string | undefined }>({
    found: NONE,
    key,
  });
  const offline = useSyncStatus().status.offline;

  useEffect(() => {
    if (active && offline) warmOwnSearch();
  }, [active, offline]);

  useEffect(() => {
    const q = query.trim();
    const setFound = (next: Found) => setShown({ found: next, key });
    if (!active || !q || place === undefined) {
      setFound(NONE);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      searchWithFallback({
        offline,
        server: () => hybridSearch(q, LIMIT, undefined, place.workspace, place.folder),
        local: () => searchHereByMeaning(q, LIMIT, place.workspace, place.folder),
      }).then(
        (next) => !stale && setFound(next),
        () => !stale && setFound(NONE),
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // `place` is read through its key: a new object for the same place is not a new search
  }, [query, active, offline, key]);

  return key !== undefined && shown.key === key ? shown.found : NONE;
}
