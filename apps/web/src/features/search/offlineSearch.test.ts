import { parseWorkspace, scopeFilter, type ServerRow, type ViewRow } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { offlineNote, prepareLocal, searchPrepared } from './offlineSearch';
import { resultEntries } from './resultEntries';

const searchLocalCopy = (query: string, notes: ViewRow[], docs: ViewRow[], limit: number) =>
  searchPrepared(query, prepareLocal(notes, docs), limit);

const row = (over: Record<string, unknown>): ViewRow =>
  ({
    id: 'n1',
    title: '',
    body: '',
    updated_at: '2026-11-01T10:00:00Z',
    trashed_at: null,
    pending: false,
    base: null,
    snapshot: null,
    ...over,
  }) as ViewRow;

describe('a local search in one workspace', () => {
  const spaces = [
    { id: 'main', name: 'Main', is_main: true, updated_at: 'x' },
    { id: 'matro', name: 'Matro', is_main: false, updated_at: 'x' },
  ].map((r) => parseWorkspace(r as ServerRow));
  const notes = [
    row({ id: 'a', body: 'nas plan', workspace_id: 'main' }),
    row({ id: 'b', body: 'nas log', workspace_id: 'matro' }),
    row({ id: 'c', body: 'nas old' }),
  ];
  const ids = (workspace: string | null) =>
    searchPrepared(
      'nas',
      prepareLocal(notes, []),
      8,
      workspace === null ? undefined : scopeFilter(workspace, spaces),
    )
      .map((r) => r.id)
      .sort();

  it('keeps the rows of that workspace, a row with none counting as Main', () => {
    expect(ids('main')).toEqual(['a', 'c']);
    expect(ids('matro')).toEqual(['b']);
  });
  it('keeps every row when there is no scope', () => {
    expect(ids(null)).toEqual(['a', 'b', 'c']);
  });
});

describe('searchLocalCopy', () => {
  it('skips trashed rows but keeps archived notes', () => {
    const notes = [
      row({ id: 'a', body: 'nas plan' }),
      row({ id: 'b', body: 'nas old', trashed_at: '2026-11-02T00:00:00Z' }),
      row({ id: 'c', body: 'nas shelf', archived_at: '2026-11-02T00:00:00Z' }),
    ];
    const docs = [row({ id: 'd', body: 'nas doc', trashed_at: '2026-11-02T00:00:00Z' })];
    const ids = searchLocalCopy('nas', notes, docs, 8).map((r) => r.id);
    expect(ids.sort()).toEqual(['a', 'c']);
  });

  it('returns the server result shape, so the palette entries work unchanged', () => {
    const notes = [
      row({
        id: 'a',
        title: 'NAS',
        body: 'two bays',
        pinned: true,
        note_tags: [{ tags: { name: 'homelab' } }],
      }),
    ];
    const [hit] = searchLocalCopy('nas', notes, [], 8);
    expect(hit).toMatchObject({ kind: 'note', id: 'a', pinned: true, tags: ['homelab'] });
    expect(resultEntries([hit!])[0]).toMatchObject({ id: 'note:a', hint: '#homelab · pinned' });
  });

  it('ranks title hits first and matches exact words, a last-word prefix and phrases', () => {
    const notes = [
      row({ id: 'body', body: 'the router config', updated_at: '2026-11-05T00:00:00Z' }),
      row({ id: 'title', title: 'Router', body: 'x' }),
      row({ id: 'other', body: 'routers are loud' }),
    ];
    const ids = (q: string) => searchLocalCopy(q, notes, [], 8).map((r) => r.id);
    expect(ids('router')).toEqual(['title', 'body', 'other']);
    expect(ids('router config')).toEqual(['body']);
    expect(ids('"router config"')).toEqual(['body']);
    expect(ids('router -loud')).toEqual(['title', 'body']);
  });

  it('answers successive queries from the same prepared rows', () => {
    const rows = prepareLocal(
      [row({ id: 'a', body: 'router config' }), row({ id: 'b', body: 'printer' })],
      [],
    );
    const ids = (q: string) => searchPrepared(q, rows, 8).map((r) => r.id);
    expect(ids('rou')).toEqual(['a']);
    expect(ids('router con')).toEqual(['a']);
    expect(ids('print')).toEqual(['b']);
  });

  it('cuts to the limit', () => {
    const notes = ['a', 'b', 'c'].map((id) => row({ id, body: 'nas' }));
    expect(searchLocalCopy('nas', notes, [], 2)).toHaveLength(2);
  });
});

describe('offlineNote', () => {
  it('shows one faint line only for local results of a real query', () => {
    expect(offlineNote(true, 'nas')).toBe('Offline · exact words');
    expect(offlineNote(true, '  ')).toBeNull();
    expect(offlineNote(false, 'nas')).toBeNull();
  });

  it('says meaning took part when this computer embedded the query', () => {
    expect(offlineNote(true, 'nas', true)).toBe('Offline · by meaning on this computer');
    expect(offlineNote(true, 'nas', false)).toBe('Offline · exact words');
    expect(offlineNote(false, 'nas', true)).toBeNull();
  });
});

describe('a result from another workspace', () => {
  const found = [
    {
      kind: 'note' as const,
      id: 'a',
      title: 'NAS',
      snippet: '',
      updatedAt: '2026-11-01T00:00:00Z',
      pinned: false,
      tags: [],
      rank: 1,
    },
  ];
  it('carries its workspace name for the palette', () => {
    expect(resultEntries(found, Date.now(), new Map([['note:a', 'Home lab']]))[0]?.place).toBe(
      'Home lab',
    );
  });
  it('has none when the search is in one workspace', () => {
    expect(resultEntries(found)[0]).not.toHaveProperty('place');
  });
});
