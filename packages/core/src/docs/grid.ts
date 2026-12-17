import type { NoteFilter } from '../noteView/noteFilters';
import { linkHost } from '../noteView/noteText';
import type { Note } from '../notes/types';
import type { Doc } from './types';

const WEEK = 7 * 86_400_000;

/**
 * Docs sit among the notes by when they were edited. The notes keep their own order (pinned
 * ones first), so a doc is only ever placed in front of an unpinned note that is older.
 */
export function mergeDocs(notes: Note[], docs: Doc[]): (Note | Doc)[] {
  const waiting = [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const out: (Note | Doc)[] = [];
  for (const note of notes) {
    while (!note.pinned && waiting[0] && waiting[0].updatedAt > note.updatedAt) {
      out.push(waiting.shift()!);
    }
    out.push(note);
  }
  return [...out, ...waiting];
}

/** Docs answer to the same chips as notes: never lists, otherwise they read the same. */
export function matchesDocFilter(doc: Doc, filter: NoteFilter, now: number = Date.now()): boolean {
  if (filter.tag && !doc.tags.includes(filter.tag)) return false;
  switch (filter.kind) {
    case 'lists':
      return false;
    case 'links':
      return linkHost(doc.body) !== null;
    case 'week':
      return now - new Date(doc.updatedAt).getTime() < WEEK;
    default:
      return true;
  }
}
