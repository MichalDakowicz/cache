import type { SearchKind, SearchResult } from './types';

export interface SearchRow {
  id: string;
  title: string;
  body: string;
  updated_at: string;
}

const SNIPPET_BEFORE = 24;
const SNIPPET_LENGTH = 120;

function firstMatch(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  const at = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0);
  return at.length ? Math.min(...at) : -1;
}

/** A short run of the body around the first hit, whitespace collapsed. */
export function makeSnippet(body: string, terms: string[]): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  const hit = firstMatch(flat, terms);
  const start = hit > SNIPPET_BEFORE ? hit - SNIPPET_BEFORE : 0;
  const slice = flat.slice(start, start + SNIPPET_LENGTH).trim();
  return `${start > 0 ? '…' : ''}${slice}${start + SNIPPET_LENGTH < flat.length ? '…' : ''}`;
}

function count(text: string, term: string): number {
  return text.toLowerCase().split(term).length - 1;
}

/** Title hits weigh most, then how often the words show up in the body (capped). */
export function scoreRow(row: SearchRow, terms: string[]): number {
  let score = 0;
  for (const t of terms) {
    score += count(row.title, t) > 0 ? 3 : 0;
    score += Math.min(count(row.body, t), 5) * 0.2;
  }
  return Math.round(score * 100) / 100;
}

export function toResult(kind: SearchKind, row: SearchRow, terms: string[]): SearchResult {
  return {
    kind,
    id: row.id,
    title: row.title,
    snippet: makeSnippet(row.body, terms),
    updatedAt: row.updated_at,
    rank: scoreRow(row, terms),
  };
}

export function byRelevance(a: SearchResult, b: SearchResult): number {
  return b.rank - a.rank || b.updatedAt.localeCompare(a.updatedAt);
}
