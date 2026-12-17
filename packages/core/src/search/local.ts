import { stripImageTokens } from '../images/tokens';
import { searchTerms } from './query';
import { byRelevance, toResult, type SearchRow } from './rank';
import type { SearchKind, SearchResult } from './types';

const WORDS = /[\p{L}\p{N}]+/gu;
const wordsOf = (text: string): string[] => (text.match(WORDS) ?? []).map((w) => w.toLowerCase());

interface Clause {
  words: string[];
  /** Quoted: the words must follow each other. */
  phrase: boolean;
  negated: boolean;
  /** The last plain word of the query also matches longer words, like the server's `:*`. */
  prefix: boolean;
}

/** `or` splits the query into alternatives; inside one, every positive clause must match and no negated one. */
function parse(input: string): Clause[][] {
  const groups: Clause[][] = [[]];
  let lastPlain: Clause | undefined;
  for (const m of input.matchAll(/"([^"]*)"|(\S+)/gu)) {
    const quoted = m[1] !== undefined;
    const raw = quoted ? m[1]! : m[2]!;
    if (!quoted && raw.toLowerCase() === 'or' && groups.at(-1)!.length) {
      groups.push([]);
      continue;
    }
    const negated = !quoted && raw.startsWith('-');
    const words = wordsOf(raw);
    if (!words.length) continue;
    const clause: Clause = { words, phrase: quoted, negated, prefix: false };
    groups.at(-1)!.push(clause);
    lastPlain = quoted || negated ? undefined : clause;
  }
  if (lastPlain) lastPlain.prefix = true;
  return groups.filter((g) => g.some((c) => !c.negated));
}

function has(tokens: string[], c: Clause): boolean {
  const word = (t: string, w: string, last: boolean) =>
    t === w || (last && c.prefix && t.startsWith(w));
  if (!c.phrase) {
    // a plain "word" with several parts (a-b) behaves like all of them
    return c.words.every((w, i) => tokens.some((t) => word(t, w, i === c.words.length - 1)));
  }
  for (let i = 0; i + c.words.length <= tokens.length; i++) {
    if (c.words.every((w, j) => tokens[i + j] === w)) return true;
  }
  return false;
}

/** Whether a note or doc answers the query the way the server's search would (exact words, no stemming). */
export function matchesQuery(query: string, title: string, body: string): boolean {
  return matches(parse(query), wordsOf(`${title}\n${stripImageTokens(body)}`));
}

const matches = (groups: Clause[][], tokens: string[]): boolean =>
  groups.length > 0 && groups.some((g) => g.every((c) => has(tokens, c) !== c.negated));

// callers that keep the same row objects between keystrokes pay for the words of a row once
const tokenCache = new WeakMap<SearchRow, string[]>();
function tokensOf(row: SearchRow): string[] {
  let tokens = tokenCache.get(row);
  if (!tokens) {
    tokens = wordsOf(`${row.title}\n${stripImageTokens(row.body)}`);
    tokenCache.set(row, tokens);
  }
  return tokens;
}

/**
 * The same result shape and order as `searchAll`, built from rows already on this device.
 * `inScope` (see scopeFilter) keeps only one workspace's rows.
 */
export function searchRows(
  query: string,
  rows: { notes: SearchRow[]; docs: SearchRow[] },
  limit: number,
  inScope: (row: SearchRow) => boolean = () => true,
): SearchResult[] {
  const terms = searchTerms(query);
  const groups = parse(query);
  const found = (kind: SearchKind, list: SearchRow[]) =>
    list
      .filter((r) => inScope(r) && matches(groups, tokensOf(r)))
      .map((r) => toResult(kind, r, terms));
  return [...found('note', rows.notes), ...found('doc', rows.docs)]
    .sort(byRelevance)
    .slice(0, limit);
}
