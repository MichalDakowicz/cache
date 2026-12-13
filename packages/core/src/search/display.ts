import { firstWords } from '../noteView/noteText';
import { plainSnippet } from './snippet';
import type { SearchResult } from './types';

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

/** `#homelab · pinned` as the boards draw it; the age when there is neither. */
export function noteResultHint(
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

/** What names a result: its title, or the text it was found in (a note's only its first words). */
export function resultLabel(r: Pick<SearchResult, 'kind' | 'title' | 'snippet'>): string {
  if (r.title) return r.title;
  const text = plainSnippet(r.snippet);
  return r.kind === 'note' ? firstWords(text) : text;
}

/** What a result says on its right: `doc` for a doc, else the note's tags, pin or age. */
export const resultHint = (
  r: Pick<SearchResult, 'kind' | 'tags' | 'pinned' | 'updatedAt'>,
  now: number,
): string => (r.kind === 'doc' ? 'doc' : noteResultHint(r, now));

export interface Segment {
  text: string;
  hit: boolean;
}

/** Splits text so every occurrence of any term (case-insensitive) is its own hit segment. */
export function highlight(text: string, terms: string[]): Segment[] {
  const needles = terms.filter(Boolean); // terms are letters and digits only
  if (!needles.length) return [{ text, hit: false }];
  const parts = text.split(new RegExp(`(${needles.join('|')})`, 'iu'));
  return parts.map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter((s) => s.text);
}

export function hasHit(text: string, terms: string[]): boolean {
  return highlight(text, terms).some((s) => s.hit);
}
