import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NO_FOUND as NONE,
  searchAll,
  searchRows,
  scopeFilter,
  searchTerms,
  searchWithFallback,
} from '@cache/core';
import { placeLabel } from '../../lib/placeNames';
import { dropStale, pickNotes, searchableNotes } from '../../lib/searchEntries';
import { requestKey, visibleFound, type Held } from '../../lib/searchRequest';
import { useOnline } from '../../native/network';
import { useHiddenRows } from '../sync/hiddenRows';
import { useNotes } from '../notes/useNotes';
import { useSearchScope } from '../workspaces/useSearchScope';

const LIMIT = 20;
/** Docs share the server's answer: it is asked for more so that 20 notes can still be shown. */
const ASKED = LIMIT * 3;
const PAUSE_MS = 120;

/**
 * Notes matching what is typed: the server's search while it answers, otherwise the exact words
 * over this phone's copy, in this workspace or in all of them. A stale answer never replaces a
 * newer one. The rows are the settled ones: a workspace delete still on its way already counts.
 */
export function useSearch(query: string) {
  const { rows, all, workspaces } = useNotes();
  const scope = useSearchScope();
  const { workspace } = scope;
  const hidden = useHiddenRows();
  const online = useOnline();
  const [held, setHeld] = useState<Held>({ key: null, found: NONE });
  const ticket = useRef(0);
  const local = useMemo(() => searchableNotes(rows), [rows]);

  // what is asked: words and scope together; null while there is nothing to ask or nowhere to look
  const key = requestKey(query, workspace);
  useEffect(() => {
    const mine = ++ticket.current;
    if (key === null) {
      setHeld({ key, found: NONE });
      return;
    }
    const timer = setTimeout(() => {
      searchWithFallback({
        offline: !online,
        server: () => searchAll(query, { limit: ASKED, workspace: workspace ?? null }),
        local: () =>
          searchRows(
            query,
            { notes: local, docs: [] },
            LIMIT,
            scopeFilter(workspace ?? null, workspaces.all),
          ),
      }).then(
        (next) => mine === ticket.current && setHeld({ key, found: next }),
        () => mine === ticket.current && setHeld({ key, found: NONE }),
      );
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [key, query, online, local, workspace, workspaces.all]);

  // an answer for another scope or other words is not shown, whatever it still holds
  const found = visibleFound(held, key, NONE);
  const results = useMemo(
    () =>
      pickNotes(dropStale(found.results, rows, workspace ?? null, workspaces.all), hidden, LIMIT),
    [found, rows, workspace, workspaces.all, hidden],
  );
  // which workspace a hit is in, said only while the search covers all of them
  const places = useMemo(() => {
    if (scope.choice !== 'all') return new Map<string, string>();
    const byId = new Map(all.map((n) => [n.id, n]));
    return new Map(
      results.flatMap((r) => {
        const note = byId.get(r.id);
        return note ? [[r.id, placeLabel(note, workspaces.all, workspaces.live)] as const] : [];
      }),
    );
  }, [results, scope.choice, all, workspaces]);

  return {
    results,
    scope,
    places,
    offline: found.offline || !online,
    terms: searchTerms(query),
  };
}
