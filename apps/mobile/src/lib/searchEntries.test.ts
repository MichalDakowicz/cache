import { describe, expect, it } from 'vitest';
import type { ViewRow } from '@cache/core';
import { highlight, resultHint, resultLabel, searchableNotes, shortAge } from './searchEntries';

const NOW = Date.parse('2026-11-17T12:00:00Z');

describe('shortAge', () => {
  it('is compact', () => {
    expect(shortAge('2026-11-17T11:30:00Z', NOW)).toBe('30m');
    expect(shortAge('2026-11-15T12:00:00Z', NOW)).toBe('2d');
    expect(shortAge('2026-10-10T12:00:00Z', NOW)).toBe('1mo');
  });
});

describe('resultHint', () => {
  it('shows tags and pinned, else the age', () => {
    expect(resultHint({ tags: ['homelab', 'a', 'b'], pinned: true, updatedAt: '' }, NOW)).toBe(
      '#homelab #a · pinned',
    );
    expect(resultHint({ tags: [], pinned: false, updatedAt: '2026-11-15T12:00:00Z' }, NOW)).toBe(
      '2d',
    );
  });
});

describe('resultLabel', () => {
  it('falls back to the first words without the hit marks', () => {
    expect(resultLabel({ title: 'NAS', snippet: '' })).toBe('NAS');
    expect(resultLabel({ title: '', snippet: 'buy milk today' })).toBe('buy milk today');
  });
});

describe('highlight', () => {
  it('marks every hit', () => {
    expect(highlight('NAS disks nas', ['nas'])).toEqual([
      { text: 'NAS', hit: true },
      { text: ' disks ', hit: false },
      { text: 'nas', hit: true },
    ]);
  });
});

describe('searchableNotes', () => {
  it('leaves the trash out but keeps the archive', () => {
    const row = (id: string, extra: Record<string, unknown>) =>
      ({ id, updated_at: 'x', pending: false, base: null, snapshot: null, ...extra }) as ViewRow;
    const out = searchableNotes([
      row('a', {}),
      row('b', { archived_at: 'y' }),
      row('c', { trashed_at: 'y' }),
    ]);
    expect(out.map((r) => r.id)).toEqual(['a', 'b']);
  });
});
