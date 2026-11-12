// Pure text helpers for retrieval and prompts. No Deno APIs, so vitest can import it.
import type { Turn } from './askRequest.ts';
import type { Kind } from './lib.ts';

export const MAX_SOURCES = 8;
const MAX_SNIPPET = 220;
const MAX_HEADING = 120;
const MAX_WORDS = 12;
const STOP = new Set(
  'the and for what how with that this are was you did does where when who why which from have has'.split(' '),
);

/** The first n characters, never ending in half of a surrogate pair. */
const cut = (s: string, n: number): string => {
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

export type Window = { aboutText: string | null; history: Turn[]; sourceChars: number };

/**
 * What of the context fits the model's window (~3 characters per token, a quarter kept for the
 * answer). `fixedChars` (system prompt and question) is never cut. Of the rest, the sources keep
 * up to half (only as much as `sourceNeed` asks for); then pasted context is trimmed to what is
 * left, the oldest history turns are dropped, and whatever remains goes back to the sources.
 */
export function planWindow(
  contextK: number,
  fixedChars: number,
  aboutText: string | null,
  history: Turn[],
  sourceNeed: number,
): Window {
  let left = Math.max(0, Math.floor(contextK * 1024 * 3 * (1 - ANSWER_SHARE)) - fixedChars);
  const reserved = Math.min(sourceNeed, Math.floor(left / 2));
  left -= reserved;
  const about = aboutText === null ? '' : cut(aboutText, left);
  left -= about.length;
  const kept: Turn[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const t = history[i]!;
    const n = t.q.length + t.a.length;
    if (n > left) break;
    kept.unshift(t);
    left -= n;
  }
  return { aboutText: about === '' ? null : about, history: kept, sourceChars: reserved + left };
}

/** The pieces in order while they fit `budget` characters; the last one may be cut short. */
export function fitPieces(pieces: PieceRow[], budget: number): PieceRow[] {
  const out: PieceRow[] = [];
  let left = budget;
  for (const p of pieces) {
    if (left <= 0) break;
    if (p.content.length <= left) {
      out.push(p);
      left -= p.content.length;
    } else {
      if (left >= 200) out.push({ ...p, content: cut(p.content, left) });
      break;
    }
  }
  return out;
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
