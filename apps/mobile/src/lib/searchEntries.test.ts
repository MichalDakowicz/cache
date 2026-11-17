import { describe, expect, it } from 'vitest';
import type { SearchResult, ViewRow } from '@cache/core';
import {
  highlight,
  offlineNote,
  pickNotes,
  resultHint,
  resultLabel,
  searchableNotes,
  shortAge,
} from './searchEntries';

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

describe('offlineNote', () => {
  it('names the exact-words search only while offline with something typed', () => {
    expect(offlineNote(true, 'milk')).toBe('Offline · exact words');
    expect(offlineNote(true, '  ')).toBeNull();
    expect(offlineNote(false, 'milk')).toBeNull();
  });
});

describe('pickNotes', () => {
  const result = (kind: 'note' | 'doc', id: string) => ({ kind, id }) as SearchResult;

  it('drops docs and keeps the first notes up to the limit', () => {
    const found = [
      result('doc', 'd1'),
      ...Array.from({ length: 30 }, (_, i) => result('note', `n${i}`)),
    ];
    const picked = pickNotes(found, new Set(), 20);
    expect(picked).toHaveLength(20);
    expect(picked[0]?.id).toBe('n0');
    expect(picked.every((r) => r.kind === 'note')).toBe(true);
  });

  it('counts the limit after the docs are gone, so docs do not eat the room', () => {
    const found = [
      ...Array.from({ length: 25 }, (_, i) => result('doc', `d${i}`)),
      result('note', 'n1'),
    ];
    expect(pickNotes(found, new Set(), 20).map((r) => r.id)).toEqual(['n1']);
  });

  it('hides notes that wait out the Undo of Delete forever', () => {
    const found = [result('note', 'a'), result('note', 'b')];
    expect(pickNotes(found, new Set(['a']), 20).map((r) => r.id)).toEqual(['b']);
  });
});
