import type { SearchFound } from '@cache/core';

/** What a search covers: a workspace (null: every one) and, in it, a folder with the ones below. */
export interface SearchPlace {
  workspace: string | null;
  folder: string | null;
}

/**
 * What a search asks for, as one key; null when there is nothing to ask: no words, or no place
 * to look in yet (the request waits, it never goes out unscoped).
 */
export const requestKey = (query: string, place: SearchPlace | undefined): string | null =>
  !query.trim() || place === undefined
    ? null
    : JSON.stringify([query, place.workspace, place.folder]);

export interface Held {
  key: string | null;
  found: SearchFound;
}

/** The answer held, only while it answers what is asked now: after a scope change the old list goes. */
export const visibleFound = (held: Held, key: string | null, none: SearchFound): SearchFound =>
  key !== null && held.key === key ? held.found : none;
