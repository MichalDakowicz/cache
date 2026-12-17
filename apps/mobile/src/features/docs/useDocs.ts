import { useMemo } from 'react';
import { selectDocView, settleRow, type Doc, type ViewRow } from '@cache/core';
import { docFromRow, type MobileDocsView } from '../../lib/docRows';
import { useNotes } from '../notes/useNotes';
import { useSyncRows } from '../sync/useSyncRows';

export interface DocsData {
  /** Settled raw rows of the docs table. */
  rows: ViewRow[];
  /** Docs for the requested view ('notes' or 'trash'), newest first. */
  docs: Doc[];
  /** Every doc on this phone (live and trashed). */
  all: Doc[];
  loaded: boolean;
  conflicted: ReadonlySet<string>;
  refused: ReadonlySet<string>;
}

/**
 * Docs for a view ('notes' | 'trash') read from this phone's local copy.
 * Trashed docs appear only in 'trash'; pending workspace deletes are settled first.
 */
export function useDocs(view: MobileDocsView = 'notes'): DocsData {
  const synced = useSyncRows('docs');
  const { workspaces } = useNotes();
  const { loaded, conflicted, refused } = synced;

  return useMemo(() => {
    const rows = synced.rows.map((r) => settleRow(r, workspaces.all));
    const all = rows.map(docFromRow);
    const docs = selectDocView(all, view === 'trash' ? 'trash' : 'docs');
    return { rows, docs, all, loaded, conflicted, refused };
  }, [synced.rows, workspaces.all, view, loaded, conflicted, refused]);
}
