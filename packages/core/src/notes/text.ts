import { isImageLine, maskImageLines } from '../images/tokens';

const TITLE_MAX = 80;

const FENCED = /(```|~~~)[\s\S]*?(\1|$)/g;
const INLINE_CODE = /`[^`\n]*`/g;
const URL = /\b[a-z][a-z0-9+.-]*:\/\/\S+|\bwww\.\S+/gi;
const TAG = /(?<![\p{L}\p{N}_&/#])#([\p{L}\p{N}_][\p{L}\p{N}_-]*)/gu;

/** Inline #tags: lowercase, unique, in order; ignores code, URLs, image lines and all-digit refs like #123. */
export function extractTags(body: string): string[] {
  const plain = maskImageLines(body)
    .replace(FENCED, ' ')
    .replace(INLINE_CODE, ' ')
    .replace(URL, ' ');
  const seen = new Set<string>();
  for (const m of plain.matchAll(TAG)) {
    const name = (m[1] ?? '').replace(/-+$/, '').toLowerCase();
    if (name && !/^\d+$/.test(name)) seen.add(name);
  }
  return [...seen];
}

/** First non-empty, non-image line with list/heading/quote markers stripped, capped in length. */
export function deriveTitle(body: string): string {
  for (const raw of body.split('\n')) {
    if (isImageLine(raw)) continue;
    const line = raw.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?)/, '').trim();
    if (line && !/^(```|~~~)/.test(line)) {
      return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…` : line;
    }
  }
  return '';
}

const BLOCK_START = /^\s*(?:[-*+]\s+\[[ xX]\]\s|```|~~~)/;

/** A first line that opens a checklist item or a code fence: the note shows no heading above it. */
export function startsWithBlock(line: string): boolean {
  return BLOCK_START.test(line);
}

/**
 * A note's stored title, which is also what a [[wikilink]] points to. A body that starts with a
 * blank line followed by plain text is untitled and stores ''. A list-first or fence-first body
 * shows no heading but keeps the title it always had, so wikilinks to it keep working.
 */
export function deriveNoteTitle(body: string): string {
  // image lines are not part of the text a title is read from
  const lines = body.split('\n').filter((l) => !isImageLine(l));
  if (!(lines[0] ?? '').trim()) {
    const first = lines.find((l) => l.trim()) ?? '';
    if (!startsWithBlock(first)) return '';
  }
  return deriveTitle(lines.join('\n'));
}
