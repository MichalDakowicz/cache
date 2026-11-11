import type { Note } from '@cache/core';
import { viewOfNote, type Section } from './sectionRules';

/** Everything the actions, menus and the sheet look notes up in: the notes and the open section's. */
export const mergeLists = (main: Note[], side: Note[]): Note[] => [...main, ...side];

/**
 * Which list takes a note that is put back after an undo: the notes, or the section that is
 * open and showing it. A note that belongs to a list nobody is looking at is left to the reload.
 */
export function restoreTarget(
  note: Pick<Note, 'archivedAt' | 'trashedAt'>,
  open: Section | null,
  shown: Section,
): 'main' | 'side' | null {
  const view = viewOfNote(note);
  if (view === 'notes') return 'main';
  return open !== null && view === shown ? 'side' : null;
}
