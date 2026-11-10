import { MARK_END, MARK_START } from './types';

export interface SnippetSegment {
  text: string;
  hit: boolean;
}

/** Splits a snippet at its hit markers into plain and highlighted runs. */
export function snippetSegments(snippet: string): SnippetSegment[] {
  const out: SnippetSegment[] = [];
  let hit = false;
  for (const part of snippet.split(new RegExp(`[${MARK_START}${MARK_END}]`, 'u'))) {
    if (part) out.push({ text: part, hit });
    hit = !hit;
  }
  return out;
}

/** The snippet without markers. */
export function plainSnippet(snippet: string): string {
  return snippet.replace(new RegExp(`[${MARK_START}${MARK_END}]`, 'gu'), '');
}
