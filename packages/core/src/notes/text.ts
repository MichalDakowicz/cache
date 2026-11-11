const TITLE_MAX = 80;

const FENCED = /(```|~~~)[\s\S]*?(\1|$)/g;
const INLINE_CODE = /`[^`\n]*`/g;
const URL = /\b[a-z][a-z0-9+.-]*:\/\/\S+|\bwww\.\S+/gi;
const TAG = /(?<![\p{L}\p{N}_&/#])#([\p{L}\p{N}_][\p{L}\p{N}_-]*)/gu;

/** Inline #tags: lowercase, unique, in order; ignores code, URLs and all-digit refs like #123. */
export function extractTags(body: string): string[] {
  const plain = body.replace(FENCED, ' ').replace(INLINE_CODE, ' ').replace(URL, ' ');
  const seen = new Set<string>();
  for (const m of plain.matchAll(TAG)) {
    const name = (m[1] ?? '').replace(/-+$/, '').toLowerCase();
    if (name && !/^\d+$/.test(name)) seen.add(name);
  }
  return [...seen];
}

/** First non-empty line with markdown list/heading/quote markers stripped, capped in length. */
export function deriveTitle(body: string): string {
  for (const raw of body.split('\n')) {
    const line = raw.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?)/, '').trim();
    if (line && !/^(```|~~~)/.test(line)) {
      return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…` : line;
    }
  }
  return '';
}

/** A note's stored title: empty when the body starts with a blank line, which is how an untitled note is kept. */
export function deriveNoteTitle(body: string): string {
  return /^[ \t]*\r?\n/.test(body) ? '' : deriveTitle(body);
}
