// Pure helpers, no Deno APIs, so vitest can import them too.

// ~500 tokens and ~60 tokens of overlap at ~4 characters per token.
export const MAX_CHARS = 2000;
export const OVERLAP_CHARS = 240;
export const MAX_PIECES = 200;
const MAX_HEADING = 120;
const MAX_TITLE = 200;
// Room left for a unit after the overlap and the blank line that joins them.
const UNIT_CHARS = MAX_CHARS - OVERLAP_CHARS - 2;

export type Piece = { heading: string; content: string };

type Section = { heading: string; text: string };

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;

/** Postgres and Ollama reject half of a surrogate pair, which a cut through an emoji leaves. */
export const stripLone = (s: string): string => s.replace(LONE_SURROGATE, '');

/** The first n characters, never ending in the middle of a surrogate pair. */
const cut = (s: string, n: number): string => stripLone(s.slice(0, n));

/** The tail of a piece that opens the next one, cut at a word boundary. */
function tail(text: string): string {
  if (text.length <= OVERLAP_CHARS) return text;
  let t = text.slice(-OVERLAP_CHARS);
  if (isLow(t.charCodeAt(0))) t = t.slice(1);
  const at = t.search(/\s/);
  return at >= 0 ? t.slice(at + 1).trim() : t;
}

/** Cuts one long paragraph into windows of at most `size`; pack() adds the overlap. */
function windows(p: string, size: number): string[] {
  const out: string[] = [];
  let start = 0;
  for (;;) {
    let end = Math.min(start + size, p.length);
    if (end < p.length) {
      const space = p.lastIndexOf(' ', end);
      if (space > start + size * 0.6) end = space;
      else if (isHigh(p.charCodeAt(end - 1)) && end - 1 > start) end -= 1;
    }
    out.push(p.slice(start, end).trim());
    if (end >= p.length) return out;
    start = end;
  }
}

/** Packs paragraphs into pieces of at most MAX_CHARS; a piece starts with the tail of the last. */
function pack(text: string): string[] {
  const units = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => (p.length > UNIT_CHARS ? windows(p, UNIT_CHARS) : [p]));
  const out: string[] = [];
  let cur = '';
  let fresh = false;
  for (const u of units) {
    if (cur && cur.length + 2 + u.length > MAX_CHARS) {
      if (fresh) out.push(cur);
      cur = tail(cur);
      fresh = false;
    }
    cur = cur ? `${cur}\n\n${u}` : u;
    fresh = true;
  }
  if (fresh) out.push(cur);
  return out;
}

/** Splits at markdown headings (not inside code fences), each section knowing its heading path. */
export function sections(body: string): Section[] {
  const out: Section[] = [];
  const stack: { level: number; text: string }[] = [];
  let heading = '';
  let lines: string[] = [];
  let fence = false;
  const flush = () => {
    const text = lines.join('\n').trim();
    if (text) out.push({ heading, text });
    lines = [];
  };
  for (const line of body.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(line)) fence = !fence;
    const m = fence ? null : /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) {
      lines.push(line);
      continue;
    }
    flush();
    const level = m[1]!.length;
    while (stack.length > 0 && stack[stack.length - 1]!.level >= level) stack.pop();
    stack.push({ level, text: cut(m[2]!, MAX_HEADING) });
    heading = stack.map((s) => s.text).join(' › ');
  }
  flush();
  return out;
}

/** Notes and docs become pieces: short text is one piece, longer text splits by headings. */
export function chunkText(title: string, body: string): Piece[] {
  const text = stripLone(body).replace(/\r\n?/g, '\n').trim();
  if (!text) {
    const t = stripLone(title).trim();
    return t ? [{ heading: '', content: cut(t, MAX_CHARS) }] : [];
  }
  if (text.length <= MAX_CHARS) return [{ heading: '', content: text }];
  const out: Piece[] = [];
  for (const s of sections(text)) {
    for (const content of pack(s.text)) out.push({ heading: s.heading, content });
    if (out.length >= MAX_PIECES) break;
  }
  return out.slice(0, MAX_PIECES);
}

/** The text that is embedded for one piece (embeddinggemma's document format). */
export function documentText(title: string, piece: Piece): string {
  const t = cut(title.trim(), MAX_TITLE) || 'none';
  const head = piece.heading ? `${piece.heading}\n` : '';
  return `title: ${t} | text: ${head}${piece.content}`;
}

/** The text that is embedded for a search query (embeddinggemma's query format). */
export function queryText(q: string): string {
  return `task: search result | query: ${stripLone(q)}`;
}
