import { buildTsq } from '../../../../../supabase/functions/ai/askText';

/** The question's words as the server's Ask/Research words side takes them: 3+ letters, no stop words. */
export const askTerms = (query: string): string[] =>
  buildTsq(query)
    .split(' | ')
    .filter(Boolean)
    .map((t) => t.replace(/:\*$/, ''));

/** How many of the terms start some word of the text (the server's `word:*` prefix match). */
export function termHits(terms: string[], text: string): number {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return terms.filter((t) => words.some((w) => w.startsWith(t))).length;
}
