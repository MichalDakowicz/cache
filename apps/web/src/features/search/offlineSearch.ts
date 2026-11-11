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
    note_tags: joined(r.note_tags),
    doc_tags: joined(r.doc_tags),
  };
}

/** What the server's `search_all` covers: nothing in the trash; archived notes still count. */
const searchable = (rows: ViewRow[]): SearchRow[] =>
  rows.filter((r) => r.trashed_at == null).map(toRow);

/** The palette's results from this device's copy, in the shape the server returns. */
export function searchLocalCopy(
  query: string,
  notes: ViewRow[],
  docs: ViewRow[],
  limit: number,
): SearchResult[] {
  return searchRows(query, { notes: searchable(notes), docs: searchable(docs) }, limit);
}

/** The one faint line at the palette's foot while its results come from this device. */
export const offlineNote = (offline: boolean, query: string): string | null =>
  offline && query.trim() ? 'Offline · exact words' : null;
