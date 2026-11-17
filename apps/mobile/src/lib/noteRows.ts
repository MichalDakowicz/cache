import { parseChecklist } from '@cache/core';
import type { Note, NotesView, Tint, ViewRow } from '@cache/core';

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

export function noteFromRow(r: ViewRow): Note {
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

/** One view of the local notes: pinned first, then the most recently edited. */
export function selectNotes(rows: ViewRow[], view: NotesView): Note[] {
  return rows
    .map(noteFromRow)
    .filter(notesIn[view])
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || time(b.updatedAt) - time(a.updatedAt));
}

/** Where a note lives, read from the note itself: the menus differ per place. */
export const viewOfNote = (note: Pick<Note, 'archivedAt' | 'trashedAt'>): NotesView =>
  note.trashedAt ? 'trash' : note.archivedAt ? 'archive' : 'notes';
