// Pure helpers for Research: planned queries, SearXNG results, page picking and text selection.
// No Deno APIs and no imports, so vitest can load this file as it is.

export const MAX_QUERY_CHARS = 200;
const MAX_URL = 2048;
const MAX_RESULT_TITLE = 300;
const MAX_RESULT_CONTENT = 600;
const MAX_CANDIDATES = 12;
const MAX_READ = 8;
const BATCH = 4;
const PER_HOST = 2;
const KEPT_TEXT = 4000;
const MIN_CUT = 100;
// Control and format characters (zero-width, direction overrides) and line separators.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const TRACKING = /^(utm_|fbclid$|gclid$|mc_|ref$)/i;

const oneLine = (s: string): string => s.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();

/** A search query from the model: one trimmed line of at most 200 characters, no control characters. */
export function sanitizeQuery(s: string): string {
  const t = oneLine(s).slice(0, MAX_QUERY_CHARS);
  const last = t.charCodeAt(t.length - 1);
  return (last >= 0xd800 && last <= 0xdbff ? t.slice(0, -1) : t).trim();
}

/** Up to `max` distinct queries from the planner's JSON answer; null when it is unusable. */
export function parseQueries(content: string, max: number, skip: string[] = []): string[] | null {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return null;
  }
  const list = (value as { queries?: unknown } | null)?.queries;
  if (!Array.isArray(list)) return null;
  const seen = new Set(skip.map((q) => q.toLowerCase()));
  const out: string[] = [];
  for (const raw of list) {
    const q = typeof raw === 'string' ? sanitizeQuery(raw) : '';
    if (q === '' || seen.has(q.toLowerCase())) continue;
    seen.add(q.toLowerCase());
    out.push(q);
    if (out.length === max) break;
  }
  return out;
}

export type WebResult = { url: string; host: string; title: string; content: string; score: number | null };

/** The hostname without a leading www., lower case. */
export const hostOf = (u: URL): string => u.hostname.toLowerCase().replace(/^www\./, '');

/** One page, one key: scheme, `www.`, fragment, tracking parameters and a trailing slash are ignored. */
export function normalizeUrl(u: URL): string {
  const params = [...u.searchParams].filter(([k]) => !TRACKING.test(k));
  const search = params.length ? `?${new URLSearchParams(params)}` : '';
  return `${hostOf(u)}${u.pathname.replace(/\/+$/, '')}${search}`;
}

/** The usable results of a SearXNG JSON answer. Everything in it is untrusted and shaped here. */
export function parseResults(payload: unknown): WebResult[] {
  const list = (payload as { results?: unknown } | null)?.results;
  if (!Array.isArray(list)) return [];
  const out: WebResult[] = [];
  for (const r of list as Record<string, unknown>[]) {
    if (r === null || typeof r !== 'object' || typeof r.url !== 'string' || r.url.length > MAX_URL) continue;
    let u: URL;
    try {
      u = new URL(r.url);
    } catch {
      continue;
    }
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) continue;
    if (u.href.length > MAX_URL) continue;
    const text = (v: unknown, max: number) => (typeof v === 'string' ? oneLine(v).slice(0, max) : '');
    out.push({
      url: u.href,
      host: hostOf(u),
      title: text(r.title, MAX_RESULT_TITLE),
      content: text(r.content, MAX_RESULT_CONTENT),
      score: typeof r.score === 'number' && Number.isFinite(r.score) ? r.score : null,
    });
  }
  return out;
}

/** The lists of one search each, merged: one entry per page, best by rank across the queries. */
export function mergeResults(lists: WebResult[][]): WebResult[] {
  const byKey = new Map<string, { r: WebResult; rank: number; first: number }>();
  let order = 0;
  for (const list of lists) {
    list.forEach((r, i) => {
      const key = normalizeUrl(new URL(r.url));
      const rank = 1 / (60 + i);
      const have = byKey.get(key);
      if (have) {
        have.rank += rank;
        if ((r.score ?? -Infinity) > (have.r.score ?? -Infinity)) have.r = { ...have.r, score: r.score };
      } else {
        byKey.set(key, { r, rank, first: order++ });
      }
    });
  }
  return [...byKey.values()]
    .sort((a, b) => b.rank - a.rank || (b.r.score ?? -Infinity) - (a.r.score ?? -Infinity) || a.first - b.first)
    .map((e) => e.r);
}

/** The candidate pages: best first, at most two per host, at most twelve. */
export function pickPages(
  results: WebResult[],
  max = MAX_CANDIDATES,
  perHost = PER_HOST,
): WebResult[] {
  const hosts = new Map<string, number>();
  const out: WebResult[] = [];
  for (const r of results) {
    const n = hosts.get(r.host) ?? 0;
    if (n >= perHost) continue;
    hosts.set(r.host, n + 1);
    out.push(r);
    if (out.length === max) break;
  }
  return out;
}

const wordsOf = (s: string): Set<string> =>
  new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 3));

/** At most `max` characters of the paragraphs that share most words with the question, in page order. */
export function selectText(paragraphs: string[], q: string, max = KEPT_TEXT): string {
  const want = wordsOf(q);
  const scored = paragraphs.map((text, i) => {
    const have = wordsOf(text);
    let hits = 0;
    for (const w of want) if (have.has(w)) hits++;
    return { text, i, hits };
  });
  const picked: typeof scored = [];
  let left = max;
  for (const p of [...scored].sort((a, b) => b.hits - a.hits || a.i - b.i)) {
    // A paragraph is cut to fit only when enough room is left for the cut to say something.
    if (p.text.length > left && left < MIN_CUT) continue;
    const text = p.text.length > left ? p.text.slice(0, left) : p.text;
    picked.push({ ...p, text });
    left -= text.length + 2;
  }
  return picked
    .sort((a, b) => a.i - b.i)
    .map((p) => p.text)
    .join('\n\n');
}

/** The engines every search asks for; wikipedia alone never decides that a search failed. */
export const SEARCH_ENGINES = 'brave,wikipedia';
/** Brave suspends the server after bursts, so the searches of a run go out this far apart. */
export const SEARCH_GAP_MS = 1500;

/**
 * A SearXNG answer as a search outcome: the results, or null (a failed search) when there were none
 * and brave (the general engine asked) is listed as unresponsive.
 */
export function searchOutcome(payload: unknown): WebResult[] | null {
  const results = parseResults(payload);
  if (results.length > 0) return results;
  const list = (payload as { unresponsive_engines?: unknown } | null)?.unresponsive_engines;
  if (!Array.isArray(list)) return results;
  const down = new Set<string>();
  for (const e of list) {
    const name = Array.isArray(e) ? e[0] : e;
    if (typeof name === 'string') down.add(name.toLowerCase());
  }
  const general = SEARCH_ENGINES.split(',').filter((n) => n !== 'wikipedia');
  return general.every((n) => down.has(n)) ? null : results;
}

const MAX_QUERIES = 5;
const FIRST_QUERIES = 3;
const MORE_QUERIES = 2;
const SHOWN_RESULTS = 10;

/**
 * Reads the candidates in order, a batch at a time, so a page that fails is replaced by a later
 * candidate; no new batch starts once `want` pages were read or `expired`. The pages keep the
 * candidates' order and are at most `want`; `tried` counts the pages attempted.
 */
export async function readInOrder<P>(
  picks: WebResult[],
  readOne: (r: WebResult) => Promise<P | null>,
  expired: () => boolean,
  want = MAX_READ,
  batch = BATCH,
): Promise<{ pages: P[]; tried: number }> {
  const pages: P[] = [];
  let tried = 0;
  for (let i = 0; i < picks.length && pages.length < want && !expired(); i += batch) {
    const part = picks.slice(i, i + batch);
    tried += part.length;
    for (const page of await Promise.all(part.map(readOne))) if (page !== null) pages.push(page);
  }
  return { pages: pages.slice(0, want), tried };
}

export type Gathered<P> = { pages: P[]; tried: number; failed: boolean };
/** What a research gather needs from the outside; `expired` is true once time is up or the client left. */
export type GatherDeps<P> = {
  planFirst: () => Promise<string>;
  planMore: (seen: { title: string; content: string }[], room: number) => Promise<string>;
  search: (q: string) => Promise<WebResult[] | null>;
  read: (picks: WebResult[]) => Promise<{ pages: P[]; tried: number }>;
  expired: () => boolean;
  /** Waits `ms` (returns early when the client left); the time counts against the gather budget. */
  wait: (ms: number) => Promise<void>;
};

/**
 * Up to two rounds of searches (five queries in all; the question itself when the planner gives
 * nothing usable), then the pages to read. Events go to `send`; page text never does.
 */
export async function gatherWith<P>(
  q: string,
  deps: GatherDeps<P>,
  send: (event: Record<string, unknown>) => void,
): Promise<Gathered<P>> {
  const queries: string[] = [];
  const lists: WebResult[][] = [];
  const search = async (qs: string[]) => {
    for (const next of qs) {
      if (queries.length > 0) await deps.wait(SEARCH_GAP_MS);
      if (deps.expired()) return;
      send({ t: 'query', q: next });
      queries.push(next);
      const found = await deps.search(next);
      if (found) lists.push(found);
    }
  };

  const first = parseQueries(await deps.planFirst(), FIRST_QUERIES);
  const own = sanitizeQuery(q);
  await search(first?.length ? first : own ? [own] : []);
  if (queries.length > 0 && lists.length === 0) {
    send({ t: 'searchfail' });
    return { pages: [], tried: 0, failed: true };
  }

  const room = Math.min(MORE_QUERIES, MAX_QUERIES - queries.length);
  if (lists.some((l) => l.length > 0) && room > 0 && !deps.expired()) {
    const seen = mergeResults(lists)
      .slice(0, SHOWN_RESULTS)
      .map((r) => ({ title: r.title.slice(0, 150), content: r.content.slice(0, 200) }));
    await search(parseQueries(await deps.planMore(seen, room), room, queries) ?? []);
  }

  const picks = pickPages(mergeResults(lists));
  if (picks.length === 0) return { pages: [], tried: 0, failed: false };
  const shown = picks.slice(0, MAX_READ);
  send({ t: 'reading', total: shown.length, hosts: [...new Set(shown.map((p) => p.host))] });
  return { ...(await deps.read(picks)), failed: false };
}
