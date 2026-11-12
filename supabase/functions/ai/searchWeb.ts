import { SEARCH_ENGINES, searchOutcome, type WebResult } from './webText.ts';

const SEARCH_MS = 10_000;
const HEALTH_MS = 1500;
// A SearXNG answer is JSON of a few hundred KB at most.
const MAX_ANSWER_BYTES = 2 * 1024 * 1024;

/**
 * One search through the owner's SearXNG (a trusted address the server is configured with, so it is
 * not put through the private-address guard). Null when it could not be asked or answered.
 */
export async function searchOnce(
  base: string,
  q: string,
  signal: AbortSignal,
): Promise<WebResult[] | null> {
  const params = new URLSearchParams({
    q,
    format: 'json',
    engines: SEARCH_ENGINES,
    safesearch: '0',
    pageno: '1',
  });
  try {
    const res = await fetch(`${base}/search?${params}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(SEARCH_MS)]),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const text = await res.text();
    if (text.length > MAX_ANSWER_BYTES) return null;
    return searchOutcome(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Whether SearXNG answers its health check. */
export async function webReachable(base: string): Promise<boolean> {
  try {
    const res = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(HEALTH_MS) });
    await res.body?.cancel().catch(() => {});
    return res.ok;
  } catch {
    return false;
  }
}
