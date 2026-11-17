import { useMemo, type ReactNode } from 'react';
import { noteFromRow, selectNotes } from '../../lib/noteRows';
import { useSyncRows } from '../sync/useSyncRows';
import { NotesContext, type NotesData } from './notesContext';

/** One read of this phone's copy, shared by the list, the open note, the menus and search. */
export function NotesProvider({ children }: { children: ReactNode }) {
  const { rows, loaded } = useSyncRows('notes');
  const data = useMemo<NotesData>(
    () => ({
      rows,
      notes: selectNotes(rows, 'notes'),
      archive: selectNotes(rows, 'archive'),
      trash: selectNotes(rows, 'trash'),
      all: rows.map(noteFromRow),
      loaded,
    }),
    [rows, loaded],
  );
  return <NotesContext.Provider value={data}>{children}</NotesContext.Provider>;
}
