import { describe, expect, it } from 'vitest';
import type { SearchResult, ViewRow, Workspace } from '@cache/core';
import { dropStale, offlineNote, pickNotes, resultLabel, searchableNotes } from './searchEntries';

describe('resultLabel', () => {
  it('falls back to the first words without the hit marks', () => {
    expect(resultLabel({ title: 'NAS', snippet: '' })).toBe('NAS');
    expect(resultLabel({ title: '', snippet: 'buy milk today' })).toBe('buy milk today');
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

  it('carries the workspace so a scoped search can filter on it', () => {
    const out = searchableNotes([
      { id: 'a', updated_at: 'x', workspace_id: 'lab' } as unknown as ViewRow,
      { id: 'b', updated_at: 'x' } as unknown as ViewRow,
    ]);
    expect(out.map((r) => r.workspace_id)).toEqual(['lab', null]);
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

describe('dropStale', () => {
  const hit = (id: string, kind: 'note' | 'doc' = 'note') => ({ kind, id }) as SearchResult;
  const row = (id: string, extra: Record<string, unknown>) =>
    ({ id, ...extra }) as unknown as ViewRow;
  const main = { id: 'main', isMain: true, deletedAt: null } as Workspace;
  const lab = { id: 'lab', isMain: false, deletedAt: null } as Workspace;
  const rows = [
    row('a', { workspace_id: 'lab' }),
    row('b', { workspace_id: 'main' }),
    row('c', { workspace_id: 'lab', trashed_at: 't' }),
  ];
  const ids = (list: SearchResult[]) => list.map((r) => r.id);

  it('drops hits the copy has in the trash or in another workspace than the one searched', () => {
    const found = [hit('a'), hit('b'), hit('c')];
    expect(ids(dropStale(found, rows, 'lab', [main, lab]))).toEqual(['a']);
  });
  it('keeps hits the copy does not have, and docs', () => {
    expect(ids(dropStale([hit('x'), hit('d', 'doc')], rows, 'lab', [main, lab]))).toEqual([
      'x',
      'd',
    ]);
  });
  it('searching every workspace still drops what is in the trash', () => {
    expect(ids(dropStale([hit('a'), hit('b'), hit('c')], rows, null, [main, lab]))).toEqual([
      'a',
      'b',
    ]);
  });
});
