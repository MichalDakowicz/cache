import { describe, expect, it } from 'vitest';
import { hasHit, highlight, noteResultHint, shortAge } from '../src/search/display';

const NOW = Date.parse('2026-03-01T00:00:00Z');

describe('highlight', () => {
  it('marks every term, case-insensitively', () => {
    expect(highlight('NAS and nas disks', ['nas'])).toEqual([
      { text: 'NAS', hit: true },
      { text: ' and ', hit: false },
      { text: 'nas', hit: true },
      { text: ' disks', hit: false },
    ]);
    expect(hasHit('disks', ['nas'])).toBe(false);
    expect(hasHit('big NAS', ['nas'])).toBe(true);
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
    expect(shortAge('2026-02-08T00:00:00Z', NOW)).toBe('3w');
    expect(shortAge('2026-01-30T00:00:00Z', NOW)).toBe('1mo');
    expect(shortAge('2024-01-01T00:00:00Z', NOW)).toBe('2y');
  });
});

describe('noteResultHint', () => {
  it('shows tags and pinned, else the age', () => {
    expect(noteResultHint({ tags: ['homelab', 'a', 'b'], pinned: true, updatedAt: '' }, NOW)).toBe(
      '#homelab #a · pinned',
    );
    expect(
      noteResultHint({ tags: [], pinned: false, updatedAt: '2026-02-26T00:00:00Z' }, NOW),
    ).toBe('3d');
  });
});
