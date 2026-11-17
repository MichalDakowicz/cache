import { createContext } from 'react';
import type { Note, ViewRow } from '@cache/core';

export interface NotesData {
  rows: ViewRow[];
  /** The live notes, pinned first. */
  notes: Note[];
  archive: Note[];
  trash: Note[];
  /** Every note whatever its place: what an open note or a menu looks itself up in. */
  all: Note[];
  loaded: boolean;
}

export const EMPTY_NOTES: NotesData = {
  rows: [],
  notes: [],
  archive: [],
  trash: [],
  all: [],
  loaded: false,
};

export const NotesContext = createContext<NotesData>(EMPTY_NOTES);
