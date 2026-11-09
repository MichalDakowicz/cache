const WORDS = /[\p{L}\p{N}]+/gu;

function wordsOf(text: string): string[] {
  return (text.match(WORDS) ?? []).map((w) => w.toLowerCase());
}

/** Plain words the user is looking for (no negated ones), for ranking and highlighting. */
export function searchTerms(input: string): string[] {
  const terms: string[] = [];
  for (const m of input.matchAll(/"([^"]*)"|(\S+)/gu)) {
    if (m[1] !== undefined) terms.push(...wordsOf(m[1]));
    else if (!m[2]!.startsWith('-')) terms.push(...wordsOf(m[2]!));
  }
  return [...new Set(terms)];
}

/**
 * Turns what was typed into a `to_tsquery('simple', …)` string. Understands "phrases",
 * -excluded and `or` like web search does, and makes the last word a prefix so partial
 * words match while typing. Only letters and digits survive, so nothing typed can break
 * the query. Returns null when there is nothing to look for.
 */
export function toTsQuery(input: string): string | null {
  let out = '';
  let joiner = '&';
  let positive = false;
  let lastIsPlainWord = false;
  for (const m of input.matchAll(/"([^"]*)"|(\S+)/gu)) {
    const quoted = m[1] !== undefined;
    const raw = quoted ? m[1]! : m[2]!;
    if (!quoted && raw.toLowerCase() === 'or' && out) {
      joiner = '|';
      continue;
    }
    const negated = !quoted && raw.startsWith('-');
    const words = wordsOf(raw);
    if (!words.length) continue;
    let term = `(${words.join(quoted ? ' <-> ' : ' & ')})`;
    if (negated) term = `!${term}`;
    else positive = true;
    out += out ? ` ${joiner} ${term}` : term;
    joiner = '&';
    lastIsPlainWord = !quoted && !negated;
  }
  if (!positive) return null;
  return lastIsPlainWord ? out.replace(/\)$/, ':*)') : out;
}
