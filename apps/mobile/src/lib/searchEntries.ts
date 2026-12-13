import {
  firstWords,
  noteResultHint,
  plainSnippet,
  workspaceOf,
  type SearchResult,
  type SearchRow,
  type ViewRow,
  type Workspace,
} from '@cache/core';

/** What names a result: its title, or the text it was found in (a note's first words, as the web has it). */
export const resultLabel = (
  r: Pick<SearchResult, 'title' | 'snippet'> & { kind?: string },
): string =>
  r.title || (r.kind === 'doc' ? plainSnippet(r.snippet) : firstWords(plainSnippet(r.snippet)));

/** What a result says on its right: `doc` for a doc, else the note's tag, pin or age. */
export const resultHint = (r: SearchResult, now: number): string =>
  r.kind === 'doc' ? 'doc' : noteResultHint(r, now);

/** Notes and docs are separate id spaces: what tells two results apart (React key, place). */
export const resultKey = (r: Pick<SearchResult, 'kind' | 'id'>): string =>
  `${r.kind === 'doc' ? 'doc' : 'note'}:${r.id}`;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const joined = (v: unknown) => (Array.isArray(v) ? (v as NonNullable<SearchRow['note_tags']>) : []);

function toSearchRow(r: ViewRow): SearchRow {
  return {
    id: r.id,
    title: str(r.title),
    body: str(r.body),
    updated_at: r.updated_at,
    pinned: r.pinned === true,
    workspace_id: typeof r.workspace_id === 'string' ? r.workspace_id : null,
    note_tags: joined(r.note_tags),
    doc_tags: joined(r.doc_tags),
  };
}

/** The note rows of this phone's copy the server's `search_all` would cover: nothing in the trash (pass rows through `settleRow` first). */
export const searchableNotes = (rows: ViewRow[]): SearchRow[] =>
  rows.filter((r) => r.trashed_at == null).map(toSearchRow);

/** The doc rows of this phone's copy the server's `search_all` would cover: nothing in the trash (pass rows through `settleRow` first). */
export const searchableDocs = (rows: ViewRow[]): SearchRow[] =>
  rows.filter((r) => r.trashed_at == null).map(toSearchRow);

export interface SearchAction {
  id: 'new-note' | 'lock';
  icon: 'plus' | 'lock';
  label: string;
}

/** The actions of the palette that make sense on the phone. */
export const ACTIONS: SearchAction[] = [
  { id: 'new-note', icon: 'plus', label: 'New note' },
  { id: 'lock', icon: 'lock', label: 'Lock now' },
];

/** The one faint line at the foot while the results come from this phone's copy. */
export const offlineNote = (offline: boolean, query: string): string | null =>
  offline && query.trim() ? 'Offline · exact words' : null;

/**
 * Notes and docs among results: drops items waiting out the Undo of "Delete forever" and keeps
 * the first `limit`. Each result carries `kind: 'note' | 'doc'`.
 */
export function pickResults(
  results: readonly SearchResult[],
  hidden: ReadonlySet<string>,
  limit: number,
): SearchResult[] {
  return results
    .filter((r) => (r.kind === 'note' || r.kind === 'doc') && !hidden.has(r.id))
    .slice(0, limit);
}

/**
 * The server's hits checked against this phone's settled copy: a note or doc that the copy has in
 * the trash, or in another workspace than the one searched, is dropped (it was moved or deleted
 * here and the server has not heard yet). A hit the copy does not have stays.
 */
export function dropStale(
  results: readonly SearchResult[],
  rows: { notes: readonly ViewRow[]; docs: readonly ViewRow[] },
  workspace: string | null,
  all: Workspace[],
): SearchResult[] {
  const noteById = new Map(rows.notes.map((r) => [r.id, r]));
  const docById = new Map(rows.docs.map((r) => [r.id, r]));
  return results.filter((r) => {
    const row = r.kind === 'doc' ? docById.get(r.id) : noteById.get(r.id);
    if (!row) return true;
    return row.trashed_at == null && (workspace === null || workspaceOf(row, all) === workspace);
  });
}
