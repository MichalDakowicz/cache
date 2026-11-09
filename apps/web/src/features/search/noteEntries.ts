import type { SearchResult } from '@cache/core';
import type { PaletteEntry } from '../../lib/palette';
import { shortAge } from './age';

export const NOTE_PREFIX = 'note:';

export function noteEntries(results: SearchResult[], now = Date.now()): PaletteEntry[] {
  return results
    .filter((r) => r.kind === 'note')
    .map((r) => ({
      id: `${NOTE_PREFIX}${r.id}`,
      group: 'Notes',
      icon: 'note',
      label: r.title || r.snippet,
      ...(r.title ? { snippet: r.snippet } : {}),
      hint: shortAge(r.updatedAt, now),
    }));
}
