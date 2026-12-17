import { useEffect, useMemo } from 'react';
import { purgeTrash } from '@cache/core';
import type { Doc, DocsView } from '@cache/core';
import { selectDocs } from '../sync/rows';
import { useSyncRows } from '../sync/useSyncRows';

export interface DocsData {
  docs: Doc[];
  loaded: boolean;
}

/** One view of the docs on this device, read from the local copy. A list that is not `enabled` is empty. */
export function useDocs(
  view: DocsView,
  enabled = true,
): DocsData & { rows: ReturnType<typeof useSyncRows>['rows'] } {
  const { rows, loaded } = useSyncRows('docs', enabled);
  const docs = useMemo(() => (enabled ? selectDocs(rows, view) : []), [rows, view, enabled]);

  useEffect(() => {
    if (view === 'docs') void purgeTrash().catch(() => undefined);
  }, [view]);

  return { docs, loaded: enabled && loaded, rows };
}
