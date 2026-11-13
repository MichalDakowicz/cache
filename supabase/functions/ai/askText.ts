// Pure text helpers for retrieval and prompts. No Deno APIs, so vitest can import it.
import type { Resume, Turn } from './askRequest.ts';
import type { Kind } from './lib.ts';

export const MAX_SOURCES = 8;
const MAX_SNIPPET = 220;
const MAX_HEADING = 120;
const MAX_WORDS = 12;
const STOP = new Set(
  'the and for what how with that this are was you did does where when who why which from have has'.split(' '),
);

/** The first n characters, never ending in half of a surrogate pair. */
export const cut = (s: string, n: number): string => {
  const t = s.slice(0, n);
  const last = t.charCodeAt(t.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? t.slice(0, -1) : t;
};

export type PieceRow = {
  kind: Kind;
  id: string;
  title: string;
  heading: string;
  content: string;
  chunk: number;
  score: number;
};

/** A to_tsquery('simple') string of the question's words, any of which may match as a prefix. */
export function buildTsq(q: string): string {
  const words = (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (w) => w.length >= 3 && !STOP.has(w),
  );
  return [...new Set(words)]
    .slice(0, MAX_WORDS)
    .map((w) => `${w}:*`)
    .join(' | ');
}

// A markdown table's separator row (|---|:--:|): a cut inside it would leave a bare dash run.
const TABLE_RULE = /^\s*[|:\- ]*\|[|:\- ]*$/;

/** The piece's text on one line, at most 220 characters, with an ellipsis where it was cut. */
export function snippetOf(content: string): string {
  const text = content
    .split('\n')
    .filter((l) => !(TABLE_RULE.test(l.trim()) && l.includes('-')))
    .join(' ');
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= MAX_SNIPPET) return flat;
  return `${cut(flat, MAX_SNIPPET - 1).trimEnd()}…`;
}

/** The 0-based line of the markdown heading a piece's path ends with; null when there is none. */
export function headingLine(body: string, heading: string): number | null {
  const last = heading.split(' › ').pop()?.trim();
  if (!last) return null;
  const lines = body.split(/\r?\n/);
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s{0,3}(```|~~~)/.test(line)) fence = !fence;
    const m = fence ? null : /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (m && cut(m[1]!, MAX_HEADING) === last) return i;
  }
  return null;
}

/** One note or doc with the pieces of it that matched, best first. */
export type Item = { kind: Kind; id: string; title: string; pieces: PieceRow[] };

/** Pieces grouped by note or doc, items in the rank order of their best piece, up to `max` items. */
export function groupItems(pieces: PieceRow[], max: number): Item[] {
  const items = new Map<string, Item>();
  for (const p of pieces) {
    const key = `${p.kind}:${p.id}`;
    const item = items.get(key);
    if (item) item.pieces.push(p);
    else if (items.size < max) items.set(key, { kind: p.kind, id: p.id, title: p.title, pieces: [p] });
  }
  return [...items.values()];
}

const ANSWER_SHARE = 0.25;
// Non-English text and code run closer to 2.5 characters per token than to 4.
const CHARS_PER_TOKEN = 2.5;
// What a `<source …>`, `<context>` or chat turn adds around its text.
export const WRAPPER_CHARS = 200;
const MIN_WEB_SHARE = 200;

export type Window = { aboutText: string | null; history: Turn[]; sourceChars: number };
/** The length a text takes in the prompt (after escaping). */
export type Size = (s: string) => number;

/** The longest start of `s` that takes at most `avail` characters in the prompt. */
export function cutTo(s: string, avail: number, size: Size): string {
  let t = cut(s, Math.max(0, avail));
  while (t.length > 0 && size(t) > avail) {
    t = cut(t, Math.min(t.length - 1, Math.floor((t.length * avail) / size(t))));
  }
  return t;
}

/**
 * What of the context fits the model's window (a quarter kept for the answer). `fixedChars` (system
 * prompt and question) is never cut. Of the rest, the sources keep up to half (only as much as
 * `sourceNeed` asks for); then pasted context is trimmed to what is left, the oldest history turns
 * are dropped, and whatever remains goes back to the sources.
 */
export function planWindow(
  contextK: number,
  fixedChars: number,
  aboutText: string | null,
  history: Turn[],
  sourceNeed: number,
  size: Size,
): Window {
  const total = Math.floor(contextK * 1024 * CHARS_PER_TOKEN * (1 - ANSWER_SHARE));
  let left = Math.max(0, total - fixedChars);
  const reserved = Math.min(sourceNeed, Math.floor(left / 2));
  left -= reserved;
  const about = aboutText === null ? '' : cutTo(aboutText, left - WRAPPER_CHARS, size);
  if (about !== '') left -= size(about) + WRAPPER_CHARS;
  const kept: Turn[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const t = history[i]!;
    const n = t.q.length + t.a.length + 2 * WRAPPER_CHARS;
    if (n > left) break;
    kept.unshift(t);
    left -= n;
  }
  return { aboutText: about === '' ? null : about, history: kept, sourceChars: reserved + left };
}

/** One piece's cost in the prompt: its text, its heading line and, for a new item, the wrapper. */
const pieceCost = (p: PieceRow, newItem: boolean, size: Size): number =>
  (newItem ? WRAPPER_CHARS : 0) + (p.heading ? size(p.heading) + 1 : 0) + size(p.content);

/** What all the pieces would take in the prompt. */
export function sourceChars(pieces: PieceRow[], size: Size): number {
  const seen = new Set<string>();
  let n = 0;
  for (const p of pieces) {
    n += pieceCost(p, !seen.has(`${p.kind}:${p.id}`), size);
    seen.add(`${p.kind}:${p.id}`);
  }
  return n;
}

/** The pieces in order while they fit `budget` characters; the last one may be cut short. */
export function fitPieces(pieces: PieceRow[], budget: number, size: Size): PieceRow[] {
  const out: PieceRow[] = [];
  const seen = new Set<string>();
  let left = budget;
  for (const p of pieces) {
    const key = `${p.kind}:${p.id}`;
    const fixed = pieceCost({ ...p, content: '' }, !seen.has(key), size);
    const avail = left - fixed;
    if (avail <= 0) break;
    if (size(p.content) <= avail) {
      out.push(p);
      left = avail - size(p.content);
      seen.add(key);
    } else {
      if (avail >= 200) out.push({ ...p, content: cutTo(p.content, avail, size) });
      break;
    }
  }
  return out;
}

/**
 * The web pages with their texts trimmed in the same proportion to fit `budget` characters in the
 * prompt. A page is dropped (from the end) only when its share would be too small to say anything.
 */
export function fitWeb<T extends { text: string }>(pages: T[], budget: number, size: Size): T[] {
  const cost = (p: T) => WRAPPER_CHARS + size(p.text);
  if (pages.reduce((n, p) => n + cost(p), 0) <= budget) return pages;
  let kept = pages;
  while (kept.length > 0 && (budget - kept.length * WRAPPER_CHARS) / kept.length < MIN_WEB_SHARE) {
    kept = kept.slice(0, -1);
  }
  const textTotal = kept.reduce((n, p) => n + size(p.text), 0);
  const factor = (budget - kept.length * WRAPPER_CHARS) / Math.max(1, textTotal);
  return kept.map((p) => ({ ...p, text: cutTo(p.text, Math.floor(size(p.text) * factor), size) }));
}

/** The size of a resume as the request carries it: UTF-8 bytes of its JSON. */
export const resumeBytes = (r: Resume): number => new TextEncoder().encode(JSON.stringify(r)).length;

/**
 * The resume within `limit` bytes: the oldest history goes first, then the pasted context. Null
 * when even the sources alone are too much (a follow-up request would be refused).
 */
export function fitResume(resume: Resume, limit: number): Resume | null {
  let r = resume;
  while (resumeBytes(r) > limit && r.history.length > 0) r = { ...r, history: r.history.slice(1) };
  if (resumeBytes(r) > limit) r = { ...r, context: null };
  return resumeBytes(r) > limit ? null : r;
}

/**
 * A tool result joins the resume, numbered after the sources it already has. When it does not fit
 * `limit` bytes its text is clipped to the bytes left; the resume is never given up for it.
 */
export function addToolSource(
  r: Resume,
  s: { server: string; tool: string; text: string },
  limit: number,
): Resume {
  const add = (text: string): Resume => ({
    ...r,
    sources: [
      ...r.sources,
      { n: r.sources.length + 1, kind: 'tool', title: `${s.server}.${s.tool}`, host: '', text },
    ],
  });
  const whole = fitResume(add(s.text), limit);
  if (whole) return whole;
  const bare = fitResume(add(''), limit);
  if (!bare) return r;
  const last = bare.sources[bare.sources.length - 1]!;
  const bytes = (t: string) => new TextEncoder().encode(JSON.stringify(t)).length - 2;
  const text = cutTo(s.text, limit - resumeBytes(bare), bytes);
  return { ...bare, sources: [...bare.sources.slice(0, -1), { ...last, text }] };
}

/** The rows of an ai_pieces answer that have the expected shape. */
export function shapePieces(rows: unknown): PieceRow[] {
  if (!Array.isArray(rows)) return [];
  const out: PieceRow[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    if (r === null || typeof r !== 'object') continue;
    const { kind, id, title, heading, content, chunk, score } = r;
    if ((kind !== 'note' && kind !== 'doc') || typeof id !== 'string') continue;
    if (typeof content !== 'string') continue;
    out.push({
      kind,
      id,
      title: typeof title === 'string' ? title : '',
      heading: typeof heading === 'string' ? heading : '',
      content,
      chunk: typeof chunk === 'number' ? chunk : 0,
      score: typeof score === 'number' ? score : 0,
    });
  }
  return out;
}
