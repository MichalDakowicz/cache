import { useEffect, useMemo } from 'react';
import { purgeTrash } from '@cache/core';
import type { Note, NotesView } from '@cache/core';
import { selectNotes } from '../sync/rows';
import { useSyncRows } from '../sync/useSyncRows';

export interface NotesData {
  notes: Note[];
  loaded: boolean;
}

/**
 * One view of the notes on this device. The list is read from the local copy and follows every
 * write and every pull, so nothing here asks the server. A list that is not `enabled` is empty.
 */
export function useNotes(
  view: NotesView,
  enabled = true,
): NotesData & { rows: ReturnType<typeof useSyncRows>['rows'] } {
  const { rows, loaded } = useSyncRows('notes', enabled);
  const notes = useMemo(() => (enabled ? selectNotes(rows, view) : []), [rows, view, enabled]);

  useEffect(() => {
    if (view === 'notes') void purgeTrash().catch(() => undefined);
  }, [view]);

  return { notes, loaded: enabled && loaded, rows };
}
