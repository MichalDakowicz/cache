import type { Row } from './bodyBlocks';

export const isList = (row: Row) => row.check || row.bullet || row.ordered !== null;

const letter = (n: number) => String.fromCharCode(96 + Math.min(n, 26));

/**
 * The number or letter each ordered row shows, '' for every other row. Counting runs per list
 * level: a plain row ends every run, a deeper level restarts under each parent, and a
 * bullet or box at a level ends the run at that level.
 */
export function markers(rows: Row[]): string[] {
  const counts: number[] = [];
  const kinds: (string | null)[] = [];
  return rows.map((row) => {
    if (!isList(row)) {
      counts.length = 0;
      kinds.length = 0;
      return '';
    }
    counts.length = Math.min(counts.length, row.level + 1);
    kinds.length = counts.length;
    if (!row.ordered) {
      counts[row.level] = 0;
      kinds[row.level] = null;
      return '';
    }
    const n = kinds[row.level] === row.ordered ? (counts[row.level] ?? 0) + 1 : 1;
    kinds[row.level] = row.ordered;
    counts[row.level] = n;
    return row.ordered === 'num' ? String(n) : letter(n);
  });
}
