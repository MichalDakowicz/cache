import type { PaletteEntry } from '../../lib/palette';
import type { LineMatch } from './findInLines';

export const IN_PREFIX = 'in:';

/** The matches inside the open note or doc as the first palette group, one row per line. */
export function inItemEntries(kind: 'note' | 'doc', matches: LineMatch[]): PaletteEntry[] {
  return matches.map((m, i) => ({
    id: `${IN_PREFIX}${i}`,
    group: kind === 'note' ? 'In this note' : 'In this doc',
    icon: kind,
    label: m.snippet,
  }));
}
