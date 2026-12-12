import { type SearchResult, firstWords, noteResultHint } from '@cache/core';
import type { PaletteEntry } from '../../lib/palette';
import { placeKey } from '../workspaces/usePlaceNames';

export const NOTE_PREFIX = 'note:';
export const DOC_PREFIX = 'doc:';

/** `#homelab · pinned` as the prototype draws it; the age when there is neither; `doc` for docs. */
export function resultHint(r: SearchResult, now: number): string {
  if (r.kind === 'doc') return 'doc';
  return noteResultHint(r, now);
}

export function resultEntries(
  results: SearchResult[],
  now = Date.now(),
  places: Map<string, string> = new Map(),
): PaletteEntry[] {
  return results.map((r) => {
    const place = places.get(placeKey(r));
    return {
      id: `${r.kind === 'note' ? NOTE_PREFIX : DOC_PREFIX}${r.id}`,
      group: 'Notes',
      icon: r.kind === 'note' ? 'note' : 'doc',
      label:
        r.title || (r.kind === 'note' ? firstWords(plainFirst(r.snippet)) : plainFirst(r.snippet)),
      snippet: r.snippet,
      hint: resultHint(r, now),
      ...(place && { place }),
    };
  });
}

function plainFirst(snippet: string): string {
  return snippet.replace(/[]/gu, '');
}
