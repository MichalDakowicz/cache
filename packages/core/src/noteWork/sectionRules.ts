import type { Note, NotesView } from '../notes/types';

export type Section = 'archive' | 'trash';

/** One section is open at a time: its label closes it, the other label switches to it. */
export const toggleSection = (open: Section | null, clicked: Section): Section | null =>
  open === clicked ? null : clicked;

/** Where a note lives, read from the note itself: the menus and keys differ per place. */
export const viewOfNote = (note: Pick<Note, 'archivedAt' | 'trashedAt'>): NotesView =>
  note.trashedAt ? 'trash' : note.archivedAt ? 'archive' : 'notes';

interface Geometry {
  /** Top of the label row and of the scroll box, both in viewport pixels. */
  rowTop: number;
  boxTop: number;
  boxHeight: number;
  scrollTop: number;
  maxScroll: number;
}

/** The scroll position that puts the label row halfway down the box, within what can scroll. */
export function halfwayScrollTop({ rowTop, boxTop, boxHeight, scrollTop, maxScroll }: Geometry) {
  const target = scrollTop + rowTop - (boxTop + boxHeight / 2);
  return Math.min(Math.max(target, 0), Math.max(maxScroll, 0));
}

/**
 * The section whose reveal is still owed. A new open section owes one; staying on the same one
 * (a remount after a doc closes, a rerender) owes nothing new, and a closed section owes none.
 */
export const pendingReveal = (
  previous: Section | null,
  section: Section | null,
  pending: Section | null,
): Section | null => (section === null ? null : section !== previous ? section : pending);
