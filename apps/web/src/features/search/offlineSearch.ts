import { searchRows, type SearchResult, type SearchRow, type ViewRow } from '@cache/core';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

const joined = (v: unknown) => (Array.isArray(v) ? (v as NonNullable<SearchRow['note_tags']>) : []);

function toRow(r: ViewRow): SearchRow {
  return {
    id: r.id,
    title: text(r.title),
    body: text(r.body),
    updated_at: r.updated_at,
    pinned: r.pinned === true,
    workspace_id: typeof r.workspace_id === 'string' ? r.workspace_id : null,
    note_tags: joined(r.note_tags),
    doc_tags: joined(r.doc_tags),
  };
}

/** What the server's `search_all` covers: nothing in the trash; archived notes still count. */
const searchable = (rows: ViewRow[]): SearchRow[] =>
  rows.filter((r) => r.trashed_at == null).map(toRow);

export interface LocalRows {
  notes: SearchRow[];
  docs: SearchRow[];
}

/** The searchable rows of this device's copy. Keep the result between keystrokes: its rows cache their words. */
export const prepareLocal = (notes: ViewRow[], docs: ViewRow[]): LocalRows => ({
  notes: searchable(notes),
  docs: searchable(docs),
});

/** The palette's results from this device's copy, in the shape the server returns. */
export const searchPrepared = (
  query: string,
  rows: LocalRows,
  limit: number,
  inScope?: (row: SearchRow) => boolean,
): SearchResult[] => searchRows(query, rows, limit, inScope);

/** The one faint line at the palette's foot while its results come from this device. */
export const offlineNote = (offline: boolean, query: string, meaning = false): string | null =>
  offline && query.trim()
    ? meaning
      ? 'Offline · by meaning on this computer'
      : 'Offline · exact words'
    : null;
