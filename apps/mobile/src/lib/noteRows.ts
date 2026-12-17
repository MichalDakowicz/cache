import { createBases, parseNote, selectView } from '@cache/core';
import type { Note, NotesView, ViewRow } from '@cache/core';
import { onForget } from '../features/sync/forgetHooks';

export type { Base } from '@cache/core';

const bases = createBases();

/** The base of a note as it was read from a row; none for one this phone did not read. */
export const baseOf = bases.baseOf;

/** The note each id last became: a row that did not change gives back the same object. */
const made = new Map<string, Note>();

/** Forgets what was made (the copy is gone): the next read starts fresh. */
export const forgetNotes = (): void => made.clear();
onForget(forgetNotes);

const SCALARS = [
  'title',
  'body',
  'pinned',
  'tint',
  'aiExcluded',
  'archivedAt',
  'trashedAt',
  'remindAt',
  'updatedAt',
  'createdAt',
  'workspaceId',
  'folderId',
] as const;

const sameNote = (a: Note, b: Note): boolean =>
  a.id === b.id &&
  SCALARS.every((k) => a[k] === b[k]) &&
  a.tags.length === b.tags.length &&
  a.tags.every((t, i) => t === b.tags[i]);

/**
 * A note from a row. One that has not changed since the last read comes back as the very same
 * object, so cards that show it do not draw again when another note is typed in.
 */
export function noteFromRow(r: ViewRow): Note {
  const fresh = parseNote(r);
  const before = made.get(r.id);
  if (before && sameNote(before, fresh)) {
    bases.remember(before, r.base);
    return before;
  }
  made.set(r.id, fresh);
  return bases.remember(fresh, r.base);
}

/** One view of the local notes: pinned first, then the most recently edited. */
export const selectNotes = (rows: ViewRow[], view: NotesView): Note[] =>
  selectView(rows.map(noteFromRow), view);
