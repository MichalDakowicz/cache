import { searchTerms } from '../search/query';

export const MEANING_QUERY_MAX = 500;

/** Words typed with a leading minus (outside quotes) that still contain a letter or digit. */
function hasExcluded(input: string): boolean {
  for (const m of input.matchAll(/"([^"]*)"|(\S+)/gu)) {
    if (m[2] !== undefined && m[2].startsWith('-') && /[\p{L}\p{N}]/u.test(m[2])) return true;
  }
  return false;
}

/**
 * What goes to the embedding model: only the words the user wants. A query that excludes anything
 * (or has nothing positive) is sent empty so the server searches by words alone and an excluded
 * word can never come back through meaning.
 */
export function meaningQuery(input: string): string {
  if (hasExcluded(input)) return '';
  const terms = searchTerms(input).filter((t) => t !== 'or');
  return terms.join(' ').slice(0, MEANING_QUERY_MAX);
}
