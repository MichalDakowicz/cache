import type { SearchResult } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { withResults, paletteEntries } from '../../lib/palette';
import { shortAge } from './age';
import { hasHit, highlight } from './highlight';
import { noteEntries } from './noteEntries';

const NOW = Date.parse('2026-03-01T00:00:00Z');
const result = (over: Partial<SearchResult>): SearchResult => ({
  kind: 'note',
  id: 'n1',
  title: 'NAS disks',
  snippet: 'two bays',
  updatedAt: '2026-01-30T00:00:00Z',
  rank: 3,
  ...over,
});

describe('noteEntries', () => {
  it('maps note results to Notes rows with an age hint', () => {
    expect(noteEntries([result({})], NOW)).toEqual([
      {
        id: 'note:n1',
        group: 'Notes',
        icon: 'note',
        label: 'NAS disks',
        snippet: 'two bays',
        hint: '1mo',
      },
    ]);
  });
  it('falls back to the snippet when a note has no title, and skips docs', () => {
    const [row, ...rest] = noteEntries([result({ title: '' }), result({ kind: 'doc' })], NOW);
    expect(row).toMatchObject({ label: 'two bays' });
    expect(row).not.toHaveProperty('snippet');
    expect(rest).toEqual([]);
  });
});

describe('withResults', () => {
  it('puts results before navigation, actions and ask', () => {
    const ids = withResults(paletteEntries('nas'), noteEntries([result({})], NOW)).map((e) => e.id);
    expect(ids).toEqual(['note:n1', 'ask']);
  });
});

describe('highlight', () => {
  it('marks every term, case-insensitively', () => {
    expect(highlight('NAS and nas disks', ['nas'])).toEqual([
      { text: 'NAS', hit: true },
      { text: ' and ', hit: false },
      { text: 'nas', hit: true },
      { text: ' disks', hit: false },
    ]);
    expect(hasHit('disks', ['nas'])).toBe(false);
  });
  it('leaves text alone without terms', () => {
    expect(highlight('abc', [])).toEqual([{ text: 'abc', hit: false }]);
  });
});

describe('shortAge', () => {
  it('uses the largest whole unit', () => {
    expect(shortAge('2026-02-28T23:59:50Z', NOW)).toBe('1m');
    expect(shortAge('2026-02-28T20:00:00Z', NOW)).toBe('4h');
    expect(shortAge('2026-02-26T00:00:00Z', NOW)).toBe('3d');
    expect(shortAge('2024-01-01T00:00:00Z', NOW)).toBe('2y');
  });
});
