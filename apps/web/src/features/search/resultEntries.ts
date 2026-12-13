import { type SearchResult, resultHint, resultLabel } from '@cache/core';
import type { PaletteEntry } from '../../lib/palette';
import { placeKey } from '../workspaces/usePlaceNames';

export const NOTE_PREFIX = 'note:';
export const DOC_PREFIX = 'doc:';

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
      label: resultLabel(r),
      snippet: r.snippet,
      hint: resultHint(r, now),
      ...(place && { place }),
    };
  });
}
