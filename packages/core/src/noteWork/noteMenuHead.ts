import { noteLabel } from '../noteView/noteText';
import type { Note } from '../notes/types';

/** The heading of a note's menu: the first words of its text, or its title. */
export const menuHead = (note: Pick<Note, 'body' | 'title'>): string =>
  noteLabel(note.body) || note.title || 'Note';
