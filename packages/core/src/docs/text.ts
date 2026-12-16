import { dropImageLines } from '../images/tokens';
import type { OutlineItem } from './types';

const FENCE = /^\s{0,3}(```|~~~)/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const WORDS_PER_MINUTE = 220;

const plain = (text: string) => text.replace(/`|\*\*|~~|\[\[|\]\]/g, '').trim();

/** Headings outside code fences, in order; inline markers are left out of the text. */
export function extractOutline(body: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  let fenced = false;
  body.split('\n').forEach((line, index) => {
    if (FENCE.test(line)) fenced = !fenced;
    else if (!fenced) {
      const m = HEADING.exec(line);
      if (m?.[2]) items.push({ level: (m[1] ?? '').length, text: plain(m[2]), line: index });
    }
  });
  return items;
}

/** Words as a reader counts them: markers and bare punctuation do not count. */
export function wordCount(body: string): number {
  return dropImageLines(body).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export const readMinutes = (words: number): number =>
  Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));

/** Nothing worth saving: blank, or just an empty heading marker. */
export const isEmptyDoc = (body: string): boolean => /^[\s#]*$/.test(body);

const EXCERPT_MAX = 140;

/** The first lines after the title as plain text, for a card. */
export function docExcerpt(body: string): string {
  const out: string[] = [];
  let fenced = false;
  let skipped = false;
  for (const raw of dropImageLines(body).split('\n')) {
    if (FENCE.test(raw)) {
      fenced = !fenced;
      continue;
    }
    if (fenced || !raw.trim()) continue;
    if (!skipped) {
      skipped = true;
      continue;
    }
    if (/^\s*#{1,6}\s/.test(raw)) continue;
    const line = raw
      .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/, '')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/[`*_]/g, '')
      .trim();
    if (line) out.push(line);
    if (out.join(' ').length > EXCERPT_MAX) break;
  }
  const text = out.join(' ');
  return text.length > EXCERPT_MAX ? `${text.slice(0, EXCERPT_MAX).trimEnd()}…` : text;
}

/** Body of a note as a doc: its first line becomes the heading that titles the doc. */
export function noteBodyAsDoc(body: string): string {
  const lines = body.replace(/^\s*\n/, '').split('\n');
  const first = lines[0] ?? '';
  if (!first.trim() || /^(#{1,6}\s|```|~~~)/.test(first)) return lines.join('\n');
  const title = first.replace(/^\s*(?:>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?)/, '');
  return ['# ' + title, ...lines.slice(1)].join('\n');
}
