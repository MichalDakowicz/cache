import { useEffect, useMemo, useRef, useState } from 'react';
import { searchAll, searchRows, searchTerms } from '@cache/core';
import { pickNotes, searchableNotes } from '../../lib/searchEntries';
import { NONE, searchWithFallback, type Found } from '../../lib/searchWithFallback';
import { useOnline } from '../../native/network';
import { useHiddenRows } from '../sync/hiddenRows';
import { useNotes } from '../notes/useNotes';

const LIMIT = 20;
/** Docs share the server's answer: it is asked for more so that 20 notes can still be shown. */
const ASKED = LIMIT * 3;
const PAUSE_MS = 120;

/**
 * Notes matching what is typed: the server's search while it answers, otherwise the exact words
 * over this phone's copy. A stale answer never replaces a newer one.
 */
export function useSearch(query: string) {
  const { rows } = useNotes();
  const hidden = useHiddenRows();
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
        server: () => searchAll(query, { limit: ASKED }),
        local: () => searchRows(query, { notes: local, docs: [] }, LIMIT),
      }).then(
        (next) => mine === ticket.current && setFound(next),
        () => mine === ticket.current && setFound(NONE),
      );
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query, online, local]);

  return {
    results: pickNotes(found.results, hidden, LIMIT),
    offline: found.offline || !online,
    terms: searchTerms(query),
  };
}
