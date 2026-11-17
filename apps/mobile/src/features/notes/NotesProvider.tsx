import { useMemo, type ReactNode } from 'react';
import { selectView } from '@cache/core';
import { noteFromRow } from '../../lib/noteRows';
import { useSyncRows } from '../sync/useSyncRows';
import { NotesContext, type NotesData } from './notesContext';

/** One read of this phone's copy, shared by the list, the open note, the menus and search. */
export function NotesProvider({ children }: { children: ReactNode }) {
  const { rows, loaded, conflicted, refused } = useSyncRows('notes');
  const data = useMemo<NotesData>(() => {
    // read once: every view and the cards shown in them share the same note objects
    const all = rows.map(noteFromRow);
    return {
      rows,
      notes: selectView(all, 'notes'),
      archive: selectView(all, 'archive'),
      trash: selectView(all, 'trash'),
      all,
      loaded,
      conflicted,
      refused,
    };
  }, [rows, loaded, conflicted, refused]);
  return <NotesContext.Provider value={data}>{children}</NotesContext.Provider>;
}
