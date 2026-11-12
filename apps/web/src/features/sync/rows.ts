import { parseChecklist } from '@cache/core';
import { rememberBase } from './bases';
import type { Doc, DocsView, Note, NotesView, Tint, ViewRow } from '@cache/core';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const orNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const time = (iso: string): number => Date.parse(iso) || 0;

/** Tag names from the joined shape the server returns (note_tags / doc_tags). */
function tagNames(join: unknown): string[] {
  if (!Array.isArray(join)) return [];
  const links = join as ({ tags?: { name?: unknown } | null } | null)[];
  return links.flatMap((l) => (typeof l?.tags?.name === 'string' ? [l.tags.name] : [])).sort();
}

export function noteFromRow(r: ViewRow): Note {
  const body = text(r.body);
  return rememberBase(
    {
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
    },
    r.base,
  );
}

export function docFromRow(r: ViewRow): Doc {
  return rememberBase(
    {
      id: r.id,
      title: text(r.title),
      body: text(r.body),
      tags: tagNames(r.doc_tags),
      fromNoteId: orNull(r.from_note_id),
      aiExcluded: r.ai_excluded === true,
      trashedAt: orNull(r.trashed_at),
      updatedAt: r.updated_at,
      createdAt: text(r.created_at),
    },
    r.base,
  );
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

/** One view of the local docs, the most recently edited first. */
export function selectDocs(rows: ViewRow[], view: DocsView): Doc[] {
  return rows
    .map(docFromRow)
    .filter((d) => (view === 'trash' ? !!d.trashedAt : !d.trashedAt))
    .sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
}
