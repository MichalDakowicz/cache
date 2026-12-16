import { stripImageTokens } from '../images/tokens';
import { MARK_END, MARK_START, type SearchKind, type SearchResult } from './types';

/** Only used when the server has no search_all function: ranking happens on this device. */
export interface SearchRow {
  id: string;
  title: string;
  body: string;
  updated_at: string;
  pinned?: boolean;
  /** Absent on a row saved before workspaces: that is Main. */
  workspace_id?: string | null;
  note_tags?: { tags: { name: string } | null }[];
  doc_tags?: { tags: { name: string } | null }[];
}

const SNIPPET_BEFORE = 24;
const SNIPPET_LENGTH = 120;

function firstMatch(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  const at = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0);
  return at.length ? Math.min(...at) : -1;
}

function markTerms(text: string, terms: string[]): string {
  if (!terms.length) return text;
  return text.replace(new RegExp(terms.join('|'), 'giu'), (m) => `${MARK_START}${m}${MARK_END}`);
}

/** A short run of the body around the first hit, whitespace collapsed, hits marked. */
export function makeSnippet(body: string, terms: string[]): string {
  const flat = stripImageTokens(body).replace(/\s+/g, ' ').trim();
  const hit = firstMatch(flat, terms);
  const start = hit > SNIPPET_BEFORE ? hit - SNIPPET_BEFORE : 0;
  const slice = markTerms(flat.slice(start, start + SNIPPET_LENGTH).trim(), terms);
  return `${start > 0 ? '…' : ''}${slice}${start + SNIPPET_LENGTH < flat.length ? '…' : ''}`;
}

function count(text: string, term: string): number {
  return text.toLowerCase().split(term).length - 1;
}

/** Title hits weigh most, then how often the words show up in the body (capped). */
export function scoreRow(row: SearchRow, terms: string[]): number {
  let score = 0;
  const body = stripImageTokens(row.body);
  for (const t of terms) {
    score += count(row.title, t) > 0 ? 3 : 0;
    score += Math.min(count(body, t), 5) * 0.2;
  }
  return Math.round(score * 100) / 100;
}

export function toResult(kind: SearchKind, row: SearchRow, terms: string[]): SearchResult {
  const joined = kind === 'note' ? row.note_tags : row.doc_tags;
  return {
    kind,
    id: row.id,
    title: row.title,
    snippet: makeSnippet(row.body, terms),
    updatedAt: row.updated_at,
    pinned: row.pinned ?? false,
    tags: (joined ?? []).flatMap((j) => (j.tags ? [j.tags.name] : [])).sort(),
    rank: scoreRow(row, terms),
  };
}

export function byRelevance(a: SearchResult, b: SearchResult): number {
  return b.rank - a.rank || b.updatedAt.localeCompare(a.updatedAt);
}
