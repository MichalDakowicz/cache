import { createContext } from 'react';
import type { Folder, Note, ViewRow, Workspace } from '@cache/core';

export interface NotesData {
  /** This phone's rows with a deleted workspace's contents already moved or trashed (`settleRow`). */
  rows: ViewRow[];
  /** The live notes, pinned first. */
  notes: Note[];
  archive: Note[];
  trash: Note[];
  /** Every note whatever its place: what an open note or a menu looks itself up in. */
  all: Note[];
  loaded: boolean;
  /** Notes with two versions waiting for a choice. */
  conflicted: ReadonlySet<string>;
  /** Notes whose last edit the server refused for good. */
  refused: ReadonlySet<string>;
  /** `all` with the deleted ones (they still place waiting notes), `live` without, Main first. */
  workspaces: { all: Workspace[]; live: Workspace[] };
  /** Every folder on this phone, deleted ones too (an item waiting to move still names its folder). */
  folders: Folder[];
  /** Notes and docs in each folder and every folder below it, for the chips and the Move list. */
  folderCounts: Map<string, number>;
}

export const EMPTY_NOTES: NotesData = {
  rows: [],
  notes: [],
  archive: [],
  trash: [],
  all: [],
  loaded: false,
  conflicted: new Set(),
  refused: new Set(),
  workspaces: { all: [], live: [] },
  folders: [],
  folderCounts: new Map(),
};

export const NotesContext = createContext<NotesData>(EMPTY_NOTES);
