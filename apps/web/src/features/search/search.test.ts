import type { SearchResult } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { withResults, paletteEntries } from '../../lib/palette';
import { shortAge } from './age';
import { hasHit, highlight } from './highlight';
import { resultEntries } from './resultEntries';

const NOW = Date.parse('2026-03-01T00:00:00Z');
const result = (over: Partial<SearchResult>): SearchResult => ({
  kind: 'note',
  id: 'n1',
  title: 'NAS disks',
  snippet: 'two bays',
  updatedAt: '2026-01-30T00:00:00Z',
  pinned: false,
  tags: [],
  rank: 3,
  ...over,
});

describe('resultEntries', () => {
  it('maps a note to a Notes row; with neither tags nor pin the hint is its age', () => {
    expect(resultEntries([result({})], NOW)).toEqual([
      {
        id: 'note:n1',
        group: 'Notes',
        icon: 'note',
        label: 'NAS disks',
        snippet: 'two bays',
        hint: '1mo',
      },
    ]);
  });
  it('shows tags and pinned like the prototype', () => {
    const hint = (over: Partial<SearchResult>) => resultEntries([result(over)], NOW)[0]!.hint;
    expect(hint({ tags: ['homelab'], pinned: true })).toBe('#homelab · pinned');
    expect(hint({ tags: ['a', 'b', 'c'] })).toBe('#a #b');
    expect(hint({ pinned: true })).toBe('pinned');
  });
  it('maps a doc to a doc-icon row hinted "doc"', () => {
    expect(resultEntries([result({ kind: 'doc', id: 'd1', tags: ['x'] })], NOW)[0]).toMatchObject({
      id: 'doc:d1',
      icon: 'doc',
      hint: 'doc',
    });
  });
  it('labels a note without a title by the first words of its text', () => {
    expect(resultEntries([result({ title: '' })], NOW)[0]).toMatchObject({ label: 'two bays' });
    const long = result({ title: '', snippet: 'one two three four five six seven eight' });
    expect(resultEntries([long], NOW)[0]).toMatchObject({ label: 'one two three four five six…' });
  });
  it('keeps the title of a titled note and the plain snippet for a doc without one', () => {
    const titled = result({
      title: 'Long title of a note that has one',
      snippet: 'a b c d e f g h',
    });
    expect(resultEntries([titled], NOW)[0]).toMatchObject({ label: titled.title });
    const doc = result({ kind: 'doc', title: '', snippet: 'a b c d e f g h' });
    expect(resultEntries([doc], NOW)[0]).toMatchObject({ label: 'a b c d e f g h' });
  });
});

describe('withResults', () => {
  it('puts results before navigation, actions and ask', () => {
    const ids = withResults(paletteEntries('nas'), resultEntries([result({})], NOW)).map(
      (e) => e.id,
    );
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
