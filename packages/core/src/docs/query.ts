import type { Doc, ListDocsOptions } from './types';

export const DOC_SELECT = '*, doc_tags(tags(name))';

export interface DocRow {
  id: string;
  title: string;
  body: string;
  from_note_id: string | null;
  ai_excluded?: boolean;
  workspace_id?: string | null;
  folder_id?: string | null;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
  doc_tags?: { tags: { name: string } | null }[];
}

/** The slice of the Supabase filter builder that listing uses (keeps this testable). */
export interface DocFilterable<T = DocListQuery> {
  is(column: string, value: null): T;
  not(column: string, op: string, value: null): T;
  order(column: string, options: { ascending: boolean }): T;
  in(column: string, values: string[]): T;
  textSearch(column: string, query: string, options: { type: 'websearch'; config: string }): T;
}

export interface DocListQuery
  extends
    DocFilterable<DocListQuery>,
    PromiseLike<{ data: unknown; error: { message: string } | null }> {}

export function applyDocListOptions(q: DocListQuery, o: ListDocsOptions): DocListQuery {
  let out = o.view === 'trash' ? q.not('trashed_at', 'is', null) : q.is('trashed_at', null);
  const text = o.query?.trim();
  if (text) out = out.textSearch('fts', text, { type: 'websearch', config: 'simple' });
  return out.order('updated_at', { ascending: false });
}

export function rowToDoc(r: DocRow): Doc {
  const tags = (r.doc_tags ?? []).flatMap((t) => (t.tags ? [t.tags.name] : [])).sort();
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    tags,
    fromNoteId: r.from_note_id,
    aiExcluded: r.ai_excluded === true,
    workspaceId: r.workspace_id ?? null,
    folderId: r.folder_id ?? null,
    trashedAt: r.trashed_at,
    updatedAt: r.updated_at,
    createdAt: r.created_at,
  };
}
