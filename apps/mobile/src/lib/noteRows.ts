import { parseChecklist } from '@cache/core';
import type { Note, NotesView, Tint, ViewRow } from '@cache/core';
import { onForget } from '../features/sync/forgetHooks';

/** The version of a note an editor was given; the server judges its edits against it. */
export interface Base {
  updatedAt: string;
  body: string;
}

const known = new WeakMap<object, Base | null>();

/** The base of a note as it was read from a row; none for one this phone did not read. */
export const baseOf = (item: object | null | undefined): Base | null =>
  (item && known.get(item)) || null;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const orNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const time = (iso: string): number => Date.parse(iso) || 0;

/** Tag names from the joined shape the server returns (note_tags). */
function tagNames(join: unknown): string[] {
  if (!Array.isArray(join)) return [];
  const links = join as ({ tags?: { name?: unknown } | null } | null)[];
  return links.flatMap((l) => (typeof l?.tags?.name === 'string' ? [l.tags.name] : [])).sort();
}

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
    known.set(before, r.base);
    return before;
  }
  made.set(r.id, fresh);
  return fresh;
}

function parseNote(r: ViewRow): Note {
  const body = text(r.body);
  const note: Note = {
    id: r.id,
    title: text(r.title),
    body,
    checklist: parseChecklist(body),
    tags: tagNames(r.note_tags),
    pinned: r.pinned === true,
    tint: orNull(r.tint) as Tint | null,
    aiExcluded: r.ai_excluded === true,
    archivedAt: orNull(r.archived_at),
    trashedAt: orNull(r.trashed_at),
    remindAt: orNull(r.remind_at),
    updatedAt: r.updated_at,
    createdAt: text(r.created_at),
  };
  known.set(note, r.base);
  return note;
}

const notesIn: Record<NotesView, (n: Note) => boolean> = {
  notes: (n) => !n.trashedAt && !n.archivedAt,
  archive: (n) => !n.trashedAt && !!n.archivedAt,
  trash: (n) => !!n.trashedAt,
};

/** One view of notes already read: pinned first, then the most recently edited. */
export function selectView(all: Note[], view: NotesView): Note[] {
  return all
    .filter(notesIn[view])
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || time(b.updatedAt) - time(a.updatedAt));
}

/** Where a note lives, read from the note itself: the menus differ per place. */
export const viewOfNote = (note: Pick<Note, 'archivedAt' | 'trashedAt'>): NotesView =>
  note.trashedAt ? 'trash' : note.archivedAt ? 'archive' : 'notes';

/** One view of the local notes: pinned first, then the most recently edited. */
export const selectNotes = (rows: ViewRow[], view: NotesView): Note[] =>
  selectView(rows.map(noteFromRow), view);
