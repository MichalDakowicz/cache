import type { Note } from '../notes/types';
import { linkHost } from './noteText';

export type KindFilter = 'all' | 'lists' | 'docs' | 'links' | 'week';

export interface NoteFilter {
  kind: KindFilter;
  tag: string | null;
}

export const NO_FILTER: NoteFilter = { kind: 'all', tag: null };
const WEEK = 7 * 86_400_000;

export function matchesFilter(note: Note, filter: NoteFilter, now: number = Date.now()): boolean {
  if (filter.tag && !note.tags.includes(filter.tag)) return false;
  switch (filter.kind) {
    case 'docs':
      return false;
    case 'lists':
      return note.checklist.length > 0;
    case 'links':
      return linkHost(note.body) !== null;
    case 'week':
      return now - new Date(note.updatedAt).getTime() < WEEK;
    default:
      return true;
  }
}

export function filterNotes(notes: Note[], filter: NoteFilter, now?: number): Note[] {
  return notes.filter((n) => matchesFilter(n, filter, now));
}

/** Tags in use, most used first, then alphabetical. */
export function tagsInUse(notes: { tags: string[] }[]): string[] {
  const counts = new Map<string, number>();
  for (const note of notes)
    for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

const FOCUS_TITLE = 'focus for this week';

/** The pinned note called "Focus for this week" always leads the pinned notes. */
export const isFocusNote = (note: Note) =>
  note.pinned && note.title.trim().toLowerCase() === FOCUS_TITLE;

export function splitPinned(notes: Note[]): { pinned: Note[]; rest: Note[] } {
  const pinned = notes.filter((n) => n.pinned);
  return {
    pinned: [...pinned.filter(isFocusNote), ...pinned.filter((n) => !isFocusNote(n))],
    rest: notes.filter((n) => !n.pinned),
  };
}
