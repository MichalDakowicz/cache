import { parseChecklist } from './checklist';
import type { ListNotesOptions, Note, NotesView, Tint } from './types';

export const NOTE_SELECT = '*, note_tags(tags(name))';

export interface NoteRow {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  tint: Tint | null;
  ai_excluded?: boolean;
  workspace_id?: string | null;
  folder_id?: string | null;
  remind_at: string | null;
  archived_at: string | null;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
  note_tags?: { tags: { name: string } | null }[];
}

/** The slice of the Supabase filter builder that listing uses (keeps this testable). */
export interface Filterable<T = ListQuery> {
  is(column: string, value: null): T;
  not(column: string, op: string, value: null): T;
  order(column: string, options: { ascending: boolean }): T;
  in(column: string, values: string[]): T;
  textSearch(column: string, query: string, options: { type: 'websearch'; config: string }): T;
}

export interface ListQuery
  extends
    Filterable<ListQuery>,
    PromiseLike<{ data: unknown; error: { message: string } | null }> {}

export function applyListOptions(q: ListQuery, o: ListNotesOptions): ListQuery {
  const byView: Record<NotesView, (x: ListQuery) => ListQuery> = {
    notes: (x) => x.is('trashed_at', null).is('archived_at', null),
    archive: (x) => x.is('trashed_at', null).not('archived_at', 'is', null),
    trash: (x) => x.not('trashed_at', 'is', null),
  };
  let out = byView[o.view](q);
  const text = o.query?.trim();
  if (text) out = out.textSearch('fts', text, { type: 'websearch', config: 'simple' });
  return out.order('pinned', { ascending: false }).order('updated_at', { ascending: false });
}

export function rowToNote(r: NoteRow): Note {
  const tags = (r.note_tags ?? []).flatMap((t) => (t.tags ? [t.tags.name] : [])).sort();
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    checklist: parseChecklist(r.body),
    tags,
    pinned: r.pinned,
    tint: r.tint,
    aiExcluded: r.ai_excluded === true,
    workspaceId: r.workspace_id ?? null,
    folderId: r.folder_id ?? null,
    archivedAt: r.archived_at,
    trashedAt: r.trashed_at,
    remindAt: r.remind_at,
    updatedAt: r.updated_at,
    createdAt: r.created_at,
  };
}
