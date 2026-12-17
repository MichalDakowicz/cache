import { ApiError } from '../request';
import { isNetworkError } from '../sync/status';
import { FolderSearchUnavailable } from './folderSearchError';
import type { SearchResult } from './types';

export interface Found {
  results: SearchResult[];
  /** The results come from this device's copy because the server could not answer. */
  offline: boolean;
  /** This device's own Ollama took part in ranking the results (only ever with offline). */
  meaning: boolean;
}
export const NONE: Found = { results: [], offline: false, meaning: false };

/** A server that has not answered by now is as good as away. */
export const SERVER_SLOW_MS = 3000;

/** The request never arrived, or the server failed on it: the copy on this device can answer instead. */
export const serverTrouble = (e: unknown): boolean =>
  isNetworkError(e) || (e instanceof ApiError && e.status >= 500);

const SLOW = Symbol('slow');

/** This device's answer: just results (words only), or results that say whether meaning took part. */
export type LocalAnswer = SearchResult[] | { results: SearchResult[]; meaning: boolean };

interface Sources {
  server: () => Promise<SearchResult[]>;
  local: () => LocalAnswer | Promise<LocalAnswer>;
  /** The device already knows the server is out of reach. */
  offline: boolean;
  slowMs?: number;
}

/**
 * Server results, or this device's own when the server is away, failing, slow or missing folder
 * search. A late server answer is ignored. Other failures (a bad query, a refusal) reject.
 */
export async function searchWithFallback(s: Sources): Promise<Found> {
  const here = async (): Promise<Found> => {
    const answer = await s.local();
    return Array.isArray(answer)
      ? { results: answer, offline: true, meaning: false }
      : { ...answer, offline: true };
  };
  if (s.offline) return here();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<typeof SLOW>((resolve) => {
    timer = setTimeout(() => resolve(SLOW), s.slowMs ?? SERVER_SLOW_MS);
  });
  try {
    const answer = await Promise.race([s.server(), slow]);
    return answer === SLOW ? await here() : { results: answer, offline: false, meaning: false };
  } catch (e) {
    if (e instanceof FolderSearchUnavailable || serverTrouble(e)) return here();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
