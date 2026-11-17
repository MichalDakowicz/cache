import {
  firstWords,
  plainSnippet,
  type SearchResult,
  type SearchRow,
  type ViewRow,
} from '@cache/core';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Compact age for a result row: 5m, 3h, 2d, 1w, 1mo, 2y. */
export function shortAge(iso: string, now = Date.now()): string {
  const ms = Math.max(0, now - new Date(iso).getTime());
  if (ms < HOUR) return `${Math.max(1, Math.floor(ms / MIN))}m`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h`;
  if (ms < 7 * DAY) return `${Math.floor(ms / DAY)}d`;
  if (ms < 30 * DAY) return `${Math.floor(ms / (7 * DAY))}w`;
  if (ms < 365 * DAY) return `${Math.floor(ms / (30 * DAY))}mo`;
  return `${Math.floor(ms / (365 * DAY))}y`;
}

const MAX_TAGS = 2;

/** "#homelab · pinned" as the board draws it; the age when there is neither. */
export function resultHint(
  r: Pick<SearchResult, 'tags' | 'pinned' | 'updatedAt'>,
  now: number,
): string {
  const tags = r.tags
    .slice(0, MAX_TAGS)
    .map((t) => `#${t}`)
    .join(' ');
  const parts = [tags, r.pinned ? 'pinned' : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : shortAge(r.updatedAt, now);
}

/** What names a result: its title, or the first words of the text it was found in. */
export const resultLabel = (r: Pick<SearchResult, 'title' | 'snippet'>): string =>
  r.title || firstWords(plainSnippet(r.snippet));

export interface Segment {
  text: string;
  hit: boolean;
}

/** Splits text so every occurrence of any term (case-insensitive) is its own hit segment. */
export function highlight(text: string, terms: string[]): Segment[] {
  const needles = terms.filter(Boolean);
  if (!needles.length) return [{ text, hit: false }];
  const parts = text.split(new RegExp(`(${needles.join('|')})`, 'iu'));
  return parts.map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter((s) => s.text);
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const joined = (v: unknown) => (Array.isArray(v) ? (v as NonNullable<SearchRow['note_tags']>) : []);

/** The rows of this phone's copy the server's `search_all` would cover: nothing in the trash. */
export const searchableNotes = (rows: ViewRow[]): SearchRow[] =>
  rows
    .filter((r) => r.trashed_at == null)
    .map((r) => ({
      id: r.id,
      title: str(r.title),
      body: str(r.body),
      updated_at: r.updated_at,
      pinned: r.pinned === true,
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
