import { describe, expect, it } from 'vitest';
import { matchRange, paletteEntries } from './palette';

describe('palette', () => {
  it('lists navigation and actions for an empty query, no ask row', () => {
    const ids = paletteEntries('').map((e) => e.id);
    expect(ids).toContain('go:vault');
    expect(ids).toContain('new-note');
    expect(ids).not.toContain('ask');
  });
  it('filters by label and always offers to ask once something is typed', () => {
    const ids = paletteEntries('no').map((e) => e.id);
    expect(ids).toEqual(['go:notes', 'new-note', 'lock', 'ask']);
    expect(paletteEntries('zzz').map((e) => e.id)).toEqual(['ask']);
  });
  it('finds the range to highlight', () => {
    expect(matchRange('New note', 'NOTE')).toEqual([4, 8]);
    expect(matchRange('New note', '')).toBeNull();
  });
});
