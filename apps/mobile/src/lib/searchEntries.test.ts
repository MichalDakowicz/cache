import { describe, expect, it } from 'vitest';
import type { SearchResult, ViewRow, Workspace } from '@cache/core';
import {
  dropStale,
  offlineNote,
  pickResults,
  resultHint,
  resultKey,
  resultLabel,
  searchableDocs,
  searchableNotes,
} from './searchEntries';

describe('resultLabel', () => {
  it('falls back to the first words without the hit marks', () => {
    expect(resultLabel({ title: 'NAS', snippet: '' })).toBe('NAS');
    expect(resultLabel({ title: '', snippet: 'buy milk today' })).toBe('buy milk today');
  });
});

describe('a doc result', () => {
  const NOW = Date.parse('2026-11-15T12:00:00Z');
  const doc = {
    kind: 'doc',
    title: '',
    snippet: 'a b c d e f g h i j',
    tags: ['ops'],
  } as SearchResult;

  it('keeps its whole text as the label when it has no title, where a note keeps only the first words', () => {
    expect(resultLabel(doc)).toBe('a b c d e f g h i j');
    expect(resultLabel({ ...doc, kind: 'note' })).not.toBe('a b c d e f g h i j');
    expect(resultLabel({ ...doc, title: 'Runbook' })).toBe('Runbook');
  });

  it('is hinted "doc", where a note is hinted with its tags', () => {
    expect(resultHint(doc, NOW)).toBe('doc');
    const note = { ...doc, kind: 'note', pinned: false, updatedAt: '2026-11-15T11:00:00Z' };
    expect(resultHint(note as SearchResult, NOW)).toBe('#ops');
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

describe('searchableDocs', () => {
  it('leaves trashed docs out and carries doc_tags and workspace_id', () => {
    const row = (id: string, extra: Record<string, unknown>) =>
      ({ id, updated_at: 'x', pending: false, base: null, snapshot: null, ...extra }) as ViewRow;
    const out = searchableDocs([
      row('d1', { workspace_id: 'lab', doc_tags: [{ tags: { name: 'ops' } }] }),
      row('d2', { trashed_at: 'y' }),
    ]);
    expect(out.map((r) => r.id)).toEqual(['d1']);
    expect(out[0]?.workspace_id).toBe('lab');
    expect(out[0]?.doc_tags).toEqual([{ tags: { name: 'ops' } }]);
  });
});

describe('offlineNote', () => {
  it('names the exact-words search only while offline with something typed', () => {
    expect(offlineNote(true, 'milk')).toBe('Offline · exact words');
    expect(offlineNote(true, '  ')).toBeNull();
    expect(offlineNote(false, 'milk')).toBeNull();
  });
});

describe('pickResults', () => {
  const result = (kind: 'note' | 'doc', id: string) => ({ kind, id }) as SearchResult;

  it('keeps both notes and docs in order up to the limit', () => {
    const found = [
      result('doc', 'd1'),
      result('note', 'n0'),
      result('doc', 'd2'),
      ...Array.from({ length: 25 }, (_, i) => result('note', `n${i + 1}`)),
    ];
    const picked = pickResults(found, new Set(), 20);
    expect(picked).toHaveLength(20);
    expect(picked.slice(0, 3).map((r) => `${r.kind}:${r.id}`)).toEqual([
      'doc:d1',
      'note:n0',
      'doc:d2',
    ]);
  });

  it('hides notes and docs that wait out the Undo of Delete forever', () => {
    const found = [result('note', 'a'), result('doc', 'd1'), result('doc', 'd2')];
    expect(pickResults(found, new Set(['a', 'd1']), 20).map((r) => r.id)).toEqual(['d2']);
  });
});

describe('dropStale', () => {
  const hit = (id: string, kind: 'note' | 'doc' = 'note') => ({ kind, id }) as SearchResult;
  const row = (id: string, extra: Record<string, unknown>) =>
    ({ id, ...extra }) as unknown as ViewRow;
  const main = { id: 'main', isMain: true, deletedAt: null } as Workspace;
  const lab = { id: 'lab', isMain: false, deletedAt: null } as Workspace;
  const noteRows = [
    row('a', { workspace_id: 'lab' }),
    row('b', { workspace_id: 'main' }),
    row('c', { workspace_id: 'lab', trashed_at: 't' }),
  ];
  const docRows = [
    row('d1', { workspace_id: 'lab' }),
    row('d2', { workspace_id: 'main' }),
    row('d3', { workspace_id: 'lab', trashed_at: 't' }),
  ];
  const rows = { notes: noteRows, docs: docRows };
  const ids = (list: SearchResult[]) => list.map((r) => r.id);

  it('drops note and doc hits the copy has in trash or in another workspace', () => {
    const found = [
      hit('a'),
      hit('b'),
      hit('c'),
      hit('d1', 'doc'),
      hit('d2', 'doc'),
      hit('d3', 'doc'),
    ];
    expect(ids(dropStale(found, rows, 'lab', [main, lab]))).toEqual(['a', 'd1']);
  });

  it('keeps note and doc hits the copy does not have yet', () => {
    expect(ids(dropStale([hit('x'), hit('dx', 'doc')], rows, 'lab', [main, lab]))).toEqual([
      'x',
      'dx',
    ]);
  });

  it('searching every workspace still drops trashed notes and docs', () => {
    const found = [
      hit('a'),
      hit('b'),
      hit('c'),
      hit('d1', 'doc'),
      hit('d2', 'doc'),
      hit('d3', 'doc'),
    ];
    expect(ids(dropStale(found, rows, null, [main, lab]))).toEqual(['a', 'b', 'd1', 'd2']);
  });
});

describe('resultKey', () => {
  it('keys a note and a doc with the same id apart', () => {
    const hits = [
      { kind: 'note', id: 'x' },
      { kind: 'doc', id: 'x' },
    ] as SearchResult[];
    expect(new Set(hits.map(resultKey))).toEqual(new Set(['note:x', 'doc:x']));
  });
});
