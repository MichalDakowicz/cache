import { useEffect, useState } from 'react';
import { isNetworkError, searchAll, type SearchResult } from '@cache/core';
import { searchLocalCopy } from './offlineSearch';
import { getSyncEngine } from '../sync/syncInstance';
import { useSyncStatus } from '../sync/useSyncStatus';

export const SEARCH_DEBOUNCE_MS = 150;
const LIMIT = 8;

interface Found {
  results: SearchResult[];
  /** The results come from this device's copy because the server could not be reached. */
  offline: boolean;
}
const NONE: Found = { results: [], offline: false };

async function searchHere(query: string): Promise<Found> {
  const engine = await getSyncEngine();
  const [notes, docs] = await Promise.all([engine.rows('notes'), engine.rows('docs')]);
  return { results: searchLocalCopy(query, notes, docs, LIMIT), offline: true };
}

/**
 * Notes and docs matching the query, fetched once typing pauses; from the local copy when the
 * server cannot be reached. The previous results stay while the next ones load so the list does
 * not flash; failures show nothing.
 */
export function useSearch(query: string, active: boolean): Found {
  const [found, setFound] = useState<Found>(NONE);
  const offline = useSyncStatus().status.offline;

  useEffect(() => {
    const q = query.trim();
    if (!active || !q) {
      setFound(NONE);
      return;
    }
    let stale = false;
    const show = (next: Found) => {
      if (!stale) setFound(next);
    };
    const timer = setTimeout(() => {
      if (offline) {
        searchHere(q).then(show, () => show(NONE));
        return;
      }
      searchAll(q, { limit: LIMIT }).then(
        (results) => show({ results, offline: false }),
        (e: unknown) => {
          if (isNetworkError(e)) searchHere(q).then(show, () => show(NONE));
          else show(NONE);
        },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, active, offline]);

  return found;
}
