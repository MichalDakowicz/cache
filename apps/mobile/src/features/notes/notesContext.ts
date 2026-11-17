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
  /** Notes with two versions waiting for a choice. */
  conflicted: ReadonlySet<string>;
  /** Notes whose last edit the server refused for good. */
  refused: ReadonlySet<string>;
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
};

export const NotesContext = createContext<NotesData>(EMPTY_NOTES);
