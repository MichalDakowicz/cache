import {
  firstWords,
  workspaceOf,
  type Workspace,
  plainSnippet,
  type SearchResult,
  type SearchRow,
  type ViewRow,
} from '@cache/core';

/** What names a result: its title, or the first words of the text it was found in. */
export const resultLabel = (r: Pick<SearchResult, 'title' | 'snippet'>): string =>
  r.title || firstWords(plainSnippet(r.snippet));

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const joined = (v: unknown) => (Array.isArray(v) ? (v as NonNullable<SearchRow['note_tags']>) : []);

/** The rows of this phone's copy the server's `search_all` would cover: nothing in the trash (a workspace deleted with its notes counts as trash: pass rows through `settleRow` first). */
export const searchableNotes = (rows: ViewRow[]): SearchRow[] =>
  rows
    .filter((r) => r.trashed_at == null)
    .map((r) => ({
      id: r.id,
      title: str(r.title),
      body: str(r.body),
      updated_at: r.updated_at,
      pinned: r.pinned === true,
      workspace_id: typeof r.workspace_id === 'string' ? r.workspace_id : null,
      note_tags: joined(r.note_tags),
      doc_tags: [],
    }));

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
 * The notes among results: docs are dropped (the phone has none), then notes that are waiting out
 * the Undo of "Delete forever", and the first `limit` stay. The server is asked for more than it
 * will show so that docs do not eat the room.
 */
export function pickNotes(
  results: readonly SearchResult[],
  hidden: ReadonlySet<string>,
  limit: number,
): SearchResult[] {
  return results.filter((r) => r.kind === 'note' && !hidden.has(r.id)).slice(0, limit);
}

/**
 * The server's hits checked against this phone's settled copy: one that the copy has in the trash,
 * or in another workspace than the one searched, is dropped (it was moved or deleted here and the
 * server has not heard yet). A hit the copy does not have stays; pending rows are not merged in.
 */
export function dropStale(
  results: readonly SearchResult[],
  rows: readonly ViewRow[],
  workspace: string | null,
  all: Workspace[],
): SearchResult[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return results.filter((r) => {
    const row = byId.get(r.id);
    if (!row || r.kind !== 'note') return true;
    return row.trashed_at == null && (workspace === null || workspaceOf(row, all) === workspace);
  });
}
