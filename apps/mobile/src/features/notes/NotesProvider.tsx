import { useEffect, useMemo, type ReactNode } from 'react';
import {
  folderTreeCounts,
  liveWorkspaces,
  parseFolder,
  parseWorkspace,
  purgeTrash,
  selectView,
  settleRow,
} from '@cache/core';
import { noteFromRow } from '../../lib/noteRows';
import { useSyncRows } from '../sync/useSyncRows';
import { publishFolders } from '../folders/folderSnapshot';
import { publishWorkspaces } from '../workspaces/workspaceSnapshot';
import { NotesContext, type NotesData } from './notesContext';

/** One read of this phone's copy, shared by the list, the open note, the menus and search. */
export function NotesProvider({ children }: { children: ReactNode }) {
  const notes = useSyncRows('notes');
  const places = useSyncRows('workspaces').rows;
  const workspaces = useMemo(
    () => ({ all: places.map(parseWorkspace), live: liveWorkspaces(places) }),
    [places],
  );
  useEffect(() => publishWorkspaces(workspaces), [workspaces]);
  const folderRows = useSyncRows('folders').rows;
  const folders = useMemo(() => folderRows.map(parseFolder), [folderRows]);
  useEffect(() => publishFolders(folders), [folders]);
  const docRows = useSyncRows('docs').rows;
  // once per run: old trash goes, then the files of images no note holds any more
  useEffect(() => void purgeTrash().catch(() => undefined), []);

  const { loaded, conflicted, refused } = notes;
  const data = useMemo<NotesData>(() => {
    // a delete still on its way already shows: its notes are in Main, or in the trash
    const rows = notes.rows.map((r) => settleRow(r, workspaces.all));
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
      workspaces,
      folders,
      folderCounts: folderTreeCounts([...rows, ...docRows], folders),
    };
  }, [notes.rows, docRows, workspaces, folders, loaded, conflicted, refused]);
  return <NotesContext.Provider value={data}>{children}</NotesContext.Provider>;
}
