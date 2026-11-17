import { useEffect, useMemo, useRef, useState } from 'react';
import { searchAll, searchRows, searchTerms } from '@cache/core';
import { searchableNotes } from '../../lib/searchEntries';
import { NONE, searchWithFallback, type Found } from '../../lib/searchWithFallback';
import { useOnline } from '../../native/network';
import { useNotes } from '../notes/useNotes';

const LIMIT = 20;
const PAUSE_MS = 120;

/** The one faint line at the foot while the results come from this phone's copy. */
export const offlineNote = (offline: boolean, query: string): string | null =>
  offline && query.trim() ? 'Offline · exact words' : null;

/**
 * Notes matching what is typed: the server's search while it answers, otherwise the exact words
 * over this phone's copy. A stale answer never replaces a newer one.
 */
export function useSearch(query: string) {
  const { rows } = useNotes();
  const online = useOnline();
  const [found, setFound] = useState<Found>(NONE);
  const ticket = useRef(0);
  const local = useMemo(() => searchableNotes(rows), [rows]);

  useEffect(() => {
    const mine = ++ticket.current;
    if (!query.trim()) {
      setFound(NONE);
      return;
    }
    const timer = setTimeout(() => {
      searchWithFallback({
        offline: !online,
        server: () => searchAll(query, { limit: LIMIT }),
        local: () => searchRows(query, { notes: local, docs: [] }, LIMIT),
      }).then(
        (next) => mine === ticket.current && setFound(next),
        () => mine === ticket.current && setFound(NONE),
      );
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query, online, local]);

  return {
    results: found.results.filter((r) => r.kind === 'note'),
    offline: found.offline || !online,
    terms: searchTerms(query),
  };
}
