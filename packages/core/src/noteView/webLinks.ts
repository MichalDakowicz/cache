import { maskImageLines } from '../images/tokens';
import { stripWww } from '../secrets/import/host';

export interface LinkSpan {
  start: number;
  end: number;
  /** The address to open: always http(s), `www.` hosts get https. */
  url: string;
}

const CANDIDATE = /(?<![\w.@/-])(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const SENTENCE_END = /[.,;:!?'"*_~`]/;
const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
/**
 * Cuts sentence punctuation and markdown emphasis off the end, and a closing bracket only when
 * nothing inside the address opened it, so `(https://a.dev/w_(x))` and `**https://a.dev**` work.
 */
function trimEnd(raw: string): string {
  // counted once: counting again at each cut would be quadratic on a run of brackets
  const open = new Map<string, number>();
  for (const char of raw) open.set(char, (open.get(char) ?? 0) + 1);
  let end = raw.length;
  while (end) {
    const last = raw[end - 1]!;
    const opener = CLOSERS[last];
    const unmatched = opener && (open.get(opener) ?? 0) < (open.get(last) ?? 0);
    if (!SENTENCE_END.test(last) && !unmatched) break;
    open.set(last, open.get(last)! - 1);
    end -= 1;
  }
  return raw.slice(0, end);
}

/**
 * The address to open for what was typed, or null when it is not a web link. Never javascript: or
 * data:. It is `new URL(x).href`, the same key the server stores a page title under.
 */
export function normalizeUrl(raw: string): string | null {
  let text = raw.trim();
  if (/^www\./i.test(text)) text = `https://${text}`;
  if (!/^https?:\/\/[^\s/?#]/i.test(text)) return null;
  try {
    const u = new URL(text);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.href;
  } catch {
    return null;
  }
}

/** Every web link in the text with its character range; image lines hold none. */
export function findLinks(text: string): LinkSpan[] {
  const out: LinkSpan[] = [];
  for (const m of maskImageLines(text).matchAll(CANDIDATE)) {
    const raw = trimEnd(m[0]);
    const url = normalizeUrl(raw);
    const start = m.index ?? 0;
    if (url) out.push({ start, end: start + raw.length, url });
  }
  return out;
}

export function firstLink(text: string): LinkSpan | null {
  return findLinks(text)[0] ?? null;
}

/** The link the offset touches, edges included, so a click at the end of an address still counts. */
export function linkAtOffset(text: string, offset: number): string | null {
  return findLinks(text).find((l) => offset >= l.start && offset <= l.end)?.url ?? null;
}

export function hostOf(url: string): string {
  try {
    return stripWww(new URL(url).host);
  } catch {
    return url;
  }
}

export interface Piece {
  text: string;
  url?: string;
}

/** Splits text into plain pieces and web links. */
export function splitLinks(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const l of findLinks(text)) {
    if (l.start > last) out.push({ text: text.slice(last, l.start) });
    out.push({ text: text.slice(l.start, l.end), url: l.url });
    last = l.end;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** True when the text is nothing but one link. */
export function isOnlyLink(text: string): boolean {
  const t = text.trim();
  const all = findLinks(t);
  return all.length === 1 && all[0]?.start === 0 && all[0]?.end === t.length;
}

const TITLE_MAX = 120;

/** A fetched page title as shown: whitespace folded, trimmed to ~120 characters; null when empty. */
export function cleanTitle(title: string | null | undefined): string | null {
  const t = (title ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1).trimEnd()}…` : t;
}
