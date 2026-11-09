import type { Note } from '@cache/core';
import { linkHost } from './noteText';

export type KindFilter = 'all' | 'lists' | 'links' | 'week';

export interface NoteFilter {
  kind: KindFilter;
  tag: string | null;
}

export const NO_FILTER: NoteFilter = { kind: 'all', tag: null };
const WEEK = 7 * 86_400_000;

export function matchesFilter(note: Note, filter: NoteFilter, now: number = Date.now()): boolean {
  if (filter.tag && !note.tags.includes(filter.tag)) return false;
  switch (filter.kind) {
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
export function tagsInUse(notes: Note[]): string[] {
  const counts = new Map<string, number>();
  for (const note of notes)
    for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

export function splitPinned(notes: Note[]): { pinned: Note[]; rest: Note[] } {
  return { pinned: notes.filter((n) => n.pinned), rest: notes.filter((n) => !n.pinned) };
}
