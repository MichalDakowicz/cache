import { parseChecklist } from '../notes/checklist';
import type { Note, NotesView, Tint } from '../notes/types';
import type { Doc, DocsView } from '../docs/types';
import type { Base } from '../sync/localWrites';
import type { ViewRow } from '../sync/types';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const orNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const time = (iso: string): number => Date.parse(iso) || 0;

/** Tag names from the joined shape the server returns (note_tags / doc_tags). */
function tagNames(join: unknown): string[] {
  if (!Array.isArray(join)) return [];
  const links = join as ({ tags?: { name?: unknown } | null } | null)[];
  return links.flatMap((l) => (typeof l?.tags?.name === 'string' ? [l.tags.name] : [])).sort();
}

export function parseNote(r: ViewRow): Note {
  const body = text(r.body);
  return {
    id: r.id,
    title: text(r.title),
    body,
    checklist: parseChecklist(body),
    tags: tagNames(r.note_tags),
    pinned: r.pinned === true,
    tint: orNull(r.tint) as Tint | null,
    aiExcluded: r.ai_excluded === true,
    workspaceId: orNull(r.workspace_id),
    folderId: orNull(r.folder_id),
    archivedAt: orNull(r.archived_at),
    trashedAt: orNull(r.trashed_at),
    remindAt: orNull(r.remind_at),
    updatedAt: r.updated_at,
    createdAt: text(r.created_at),
  };
}

export function parseDoc(r: ViewRow): Doc {
  return {
    id: r.id,
    title: text(r.title),
    body: text(r.body),
    tags: tagNames(r.doc_tags),
    fromNoteId: orNull(r.from_note_id),
    aiExcluded: r.ai_excluded === true,
    workspaceId: orNull(r.workspace_id),
    folderId: orNull(r.folder_id),
    trashedAt: orNull(r.trashed_at),
    updatedAt: r.updated_at,
    createdAt: text(r.created_at),
  };
}

export interface Bases {
  /** Remembers which server version a note or doc was read from, so an editor can hand it back. */
  remember: <T extends object>(item: T, base: Base | null) => T;
  /** The base of a note or doc as it was read; none for one this app did not read from a row. */
  baseOf: (item: object | null | undefined) => Base | null;
}

export function createBases(): Bases {
  const known = new WeakMap<object, Base | null>();
  return {
    remember(item, base) {
      known.set(item, base);
      return item;
    },
    baseOf: (item) => (item && known.get(item)) || null,
  };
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

/** One view of docs already read, the most recently edited first. */
export function selectDocView(all: Doc[], view: DocsView): Doc[] {
  return all
    .filter((d) => (view === 'trash' ? !!d.trashedAt : !d.trashedAt))
    .sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
}
