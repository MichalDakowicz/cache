import { ApiError, isNetworkError, type SearchResult } from '@cache/core';

export interface Found {
  results: SearchResult[];
  /** The results come from this device's copy because the server could not answer. */
  offline: boolean;
}
export const NONE: Found = { results: [], offline: false };

/** A server that has not answered by now is as good as away. */
export const SERVER_SLOW_MS = 3000;

/** The request never arrived, or the server failed on it: the copy on this device can answer instead. */
export const serverTrouble = (e: unknown): boolean =>
  isNetworkError(e) || (e instanceof ApiError && e.status >= 500);

const SLOW = Symbol('slow');

interface Sources {
  server: () => Promise<SearchResult[]>;
  local: () => Promise<SearchResult[]>;
  /** The device already knows the server is out of reach. */
  offline: boolean;
  slowMs?: number;
}

/**
 * Server results, or this device's own when the server is away, failing or slow. A late server
 * answer is ignored. Other failures (a bad query, a refusal) reject.
 */
export async function searchWithFallback(s: Sources): Promise<Found> {
  const here = async (): Promise<Found> => ({ results: await s.local(), offline: true });
  if (s.offline) return here();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<typeof SLOW>((resolve) => {
    timer = setTimeout(() => resolve(SLOW), s.slowMs ?? SERVER_SLOW_MS);
  });
  try {
    const answer = await Promise.race([s.server(), slow]);
    return answer === SLOW ? await here() : { results: answer, offline: false };
  } catch (e) {
    if (serverTrouble(e)) return here();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
