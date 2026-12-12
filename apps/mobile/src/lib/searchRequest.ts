import type { SearchFound } from '@cache/core';

/** `undefined`: "this workspace" is not known yet; `null`: every workspace. */
export type SearchScopeId = string | null | undefined;

/**
 * What a search asks for, as one key; null when there is nothing to ask: no words, or no workspace
 * to look in yet (the request waits, it never goes out unscoped).
 */
export const requestKey = (query: string, workspace: SearchScopeId): string | null =>
  !query.trim() || workspace === undefined ? null : JSON.stringify([query, workspace]);

export interface Held {
  key: string | null;
  found: SearchFound;
}

/** The answer held, only while it answers what is asked now: after a scope change the old list goes. */
export const visibleFound = (held: Held, key: string | null, none: SearchFound): SearchFound =>
  key !== null && held.key === key ? held.found : none;
