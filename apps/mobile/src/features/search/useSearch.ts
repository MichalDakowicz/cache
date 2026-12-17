import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NO_FOUND as NONE,
  folderFilter,
  scopeFilter,
  searchAll,
  searchRows,
  searchTerms,
  searchWithFallback,
} from '@cache/core';
import { placeLabel } from '../../lib/placeNames';
import {
  dropStale,
  pickResults,
  resultKey,
  searchableDocs,
  searchableNotes,
} from '../../lib/searchEntries';
import { requestKey, visibleFound, type Held } from '../../lib/searchRequest';
import { useOnline } from '../../native/network';
import { useDocs } from '../docs/useDocs';
import { useNotes } from '../notes/useNotes';
import { useHiddenRows } from '../sync/hiddenRows';
import { useSearchScope } from '../workspaces/useSearchScope';

const LIMIT = 20;
const PAUSE_MS = 120;

/**
 * Notes and docs matching what is typed: the server's search while it answers, otherwise the exact
 * words over this phone's copy, in this workspace or in all of them. A stale answer never replaces
 * a newer one. Rows are the settled ones: a workspace delete still on its way already counts.
 */
export function useSearch(query: string) {
  const { rows: noteRows, all: allNotes, workspaces, folders } = useNotes();
  const { rows: docRows, all: allDocs } = useDocs('notes');
  const scope = useSearchScope();
  const place = scope.place;
  const workspace = place?.workspace;
  const folder = place?.folder ?? null;
  const hidden = useHiddenRows();
  const online = useOnline();
  const [held, setHeld] = useState<Held>({ key: null, found: NONE });
  const ticket = useRef(0);
  const localNotes = useMemo(() => searchableNotes(noteRows), [noteRows]);
  const localDocs = useMemo(() => searchableDocs(docRows), [docRows]);
  // the rows in the folder or below it, as a delete not yet pulled leaves them
  const inFolder = useMemo(() => folderFilter(folder, folders), [folder, folders]);
  const insideIds = useMemo(
    () =>
      folder === null ? null : new Set([...noteRows, ...docRows].filter(inFolder).map((r) => r.id)),
    [folder, noteRows, docRows, inFolder],
  );

  // what is asked: words and scope together; null while there is nothing to ask or nowhere to look
  const key = requestKey(query, place);
  useEffect(() => {
    const mine = ++ticket.current;
    if (key === null) {
      setHeld({ key, found: NONE });
      return;
    }
    const inWorkspace = scopeFilter(workspace ?? null, workspaces.all);
    const timer = setTimeout(() => {
      searchWithFallback({
        offline: !online,
        server: () => searchAll(query, { limit: LIMIT, workspace: workspace ?? null, folder }),
        local: () =>
          searchRows(
            query,
            { notes: localNotes, docs: localDocs },
            LIMIT,
            (row) => inWorkspace(row) && (insideIds === null || insideIds.has(row.id)),
          ),
      }).then(
        (next) => mine === ticket.current && setHeld({ key, found: next }),
        () => mine === ticket.current && setHeld({ key, found: NONE }),
      );
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [key, query, online, localNotes, localDocs, workspace, folder, insideIds, workspaces.all]);

  // an answer for another scope or other words is not shown, whatever it still holds
  const found = visibleFound(held, key, NONE);
  const results = useMemo(
    () =>
      pickResults(
        dropStale(
          found.results,
          { notes: noteRows, docs: docRows },
          workspace ?? null,
          workspaces.all,
          (row) => insideIds === null || insideIds.has(row.id),
        ),
        hidden,
        LIMIT,
      ),
    [found, noteRows, docRows, workspace, workspaces.all, insideIds, hidden],
  );
  // where a hit is: its folder path in any scope, the workspace too while the search covers all
  const places = useMemo(() => {
    const everywhere = scope.choice === 'all';
    const notesById = new Map(allNotes.map((n) => [n.id, n]));
    const docsById = new Map(allDocs.map((d) => [d.id, d]));
    return new Map(
      results.flatMap((r) => {
        const item = r.kind === 'doc' ? docsById.get(r.id) : notesById.get(r.id);
        const label =
          item && (everywhere || typeof item.folderId === 'string')
            ? placeLabel(item, workspaces.all, workspaces.live, folders)
            : '';
        return label ? [[resultKey(r), label] as const] : [];
      }),
    );
  }, [results, scope.choice, allNotes, allDocs, workspaces, folders]);

  return {
    results,
    scope,
    places,
    offline: found.offline || !online,
    terms: searchTerms(query),
  };
}
