import { extractTags } from '@cache/core';

/** What may stand in a tag name, as the body's `#tag` reads it. */
export const cleanTag = (raw: string): string =>
  raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/-+$/, '')
    .toLowerCase();

/** Whether the note's tags already hold this name, however it was typed. */
export const hasTag = (tags: readonly string[], raw: string): boolean =>
  tags.includes(cleanTag(raw));

const BLOCK_LINE = /^\s*(?:[-*+]\s|\d+\.\s|[a-z]\.\s)/;

/**
 * The body with `#tag` added, which is how a note holds its tags. It goes after the last line of
 * plain text, or on a line of its own after a list or a rule; a body that has the tag already
 * stays as it is.
 */
export function addTagToBody(body: string, tag: string): string {
  const name = cleanTag(tag);
  if (!name || extractTags(body).includes(name)) return body;
  const trimmed = body.replace(/\s+$/, '');
  if (!trimmed) return `#${name}`;
  const lines = trimmed.split('\n');
  const last = lines[lines.length - 1] ?? '';
  const alone = BLOCK_LINE.test(last) || /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(last);
  return alone ? `${trimmed}\n#${name}` : `${trimmed} #${name}`;
}
