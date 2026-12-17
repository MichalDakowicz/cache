import { beforeEach, describe, expect, it, vi } from 'vitest';

type Result = {
  data: unknown;
  error: { message: string; code: string } | null;
  status?: number;
};
const calls: { table: string; ops: [string, unknown[]][] }[] = [];
const rpcCalls: [string, unknown][] = [];
let rows: Record<string, unknown[]> = {};
let rpcResult: Result = { data: [], error: null };
let failWith: string | null = null;
let failStatus: number | undefined;
let noWorkspaceColumn = false;

vi.mock('../auth', () => ({
  getClient: () => ({
    rpc(name: string, args: unknown) {
      rpcCalls.push([name, args]);
      return Promise.resolve(rpcResult);
    },
    from(table: string) {
      const call = { table, ops: [] as [string, unknown[]][] };
      calls.push(call);
      const q: Record<string, unknown> = {};
      for (const op of ['select', 'is', 'eq', 'textSearch', 'order', 'limit']) {
        q[op] = (...args: unknown[]) => {
          call.ops.push([op, args]);
          return q;
        };
      }
      const scoped = () => call.ops.some(([op, args]) => op === 'eq' && args[0] === 'workspace_id');
      q.then = (done: (r: unknown) => unknown) =>
        done(
          noWorkspaceColumn && scoped()
            ? { data: null, error: { message: 'no column', code: '42703' }, status: 400 }
            : failWith
              ? { data: null, error: { message: failWith }, status: failStatus }
              : { data: rows[table] ?? [], error: null },
        );
      return q;
    },
  }),
}));

import { parseFolder } from '../folders/model';
import { folderFilter } from '../folders/scope';
import { searchAll } from './api';
import { searchRows } from './local';
import { searchWithFallback } from './withFallback';

const MISSING = { message: 'no such function', code: 'PGRST202' };

beforeEach(() => {
  calls.length = 0;
  rpcCalls.length = 0;
  rows = {};
  failWith = null;
  failStatus = undefined;
  noWorkspaceColumn = false;
  rpcResult = { data: [], error: null };
});

describe('searchAll with the search_all function', () => {
  it('does not touch the server for an empty query', async () => {
    expect(await searchAll('  ')).toEqual([]);
    expect(rpcCalls).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it('sends the prefix tsquery and the limit', async () => {
    await searchAll('nas dis', { limit: 8 });
    expect(rpcCalls).toEqual([['search_all', { q: '(nas) & (dis:*)', lim: 8 }]]);
    expect(calls).toHaveLength(0);
  });

  it('sends the workspace only when there is one', async () => {
    await searchAll('nas', { workspace: null });
    await searchAll('nas', { workspace: 'w1' });
    expect(rpcCalls).toEqual([
      ['search_all', { q: '(nas:*)', lim: 20 }],
      ['search_all', { q: '(nas:*)', lim: 20, p_workspace: 'w1' }],
    ]);
  });

  it('sends the folder as p_folder next to the workspace, and nothing without one', async () => {
    await searchAll('nas', { workspace: 'w1', folder: 'f1' });
    await searchAll('nas', { workspace: 'w1', folder: null });
    expect(rpcCalls).toEqual([
      ['search_all', { q: '(nas:*)', lim: 20, p_workspace: 'w1', p_folder: 'f1' }],
      ['search_all', { q: '(nas:*)', lim: 20, p_workspace: 'w1' }],
    ]);
  });

  it('maps rows as ranked by the server, without re-ranking', async () => {
    rpcResult = {
      error: null,
      data: [
        {
          kind: 'note',
          id: 'n1',
          title: 'NAS',
          snippet: 'the nas box',
          updated_at: '2026-01-01T00:00:00Z',
          pinned: true,
          tags: ['homelab'],
          rank: 0.2,
        },
        {
          kind: 'doc',
          id: 'd1',
          title: 'Backups',
          snippet: 'x',
          updated_at: '2026-01-03T00:00:00Z',
          pinned: false,
          tags: null,
          rank: 0.9,
        },
      ],
    };
    expect(await searchAll('nas')).toEqual([
      {
        kind: 'note',
        id: 'n1',
        title: 'NAS',
        snippet: 'the nas box',
        updatedAt: '2026-01-01T00:00:00Z',
        pinned: true,
        tags: ['homelab'],
        rank: 0.2,
      },
      expect.objectContaining({ kind: 'doc', id: 'd1', tags: [], rank: 0.9 }),
    ]);
  });

  it('throws other errors without falling back', async () => {
    rpcResult = { data: null, error: { message: 'boom', code: '500' } };
    await expect(searchAll('nas')).rejects.toThrow('boom');
    expect(calls).toHaveLength(0);
  });
});

describe('searchAll when the server cannot be reached', () => {
  it('throws an error with status 0 so callers can tell offline', async () => {
    rpcResult = {
      data: null,
      error: { message: 'TypeError: Failed to fetch', code: '' },
      status: 0,
    };
    await expect(searchAll('nas')).rejects.toMatchObject({ status: 0 });
  });

  it('keeps the status of a server error so callers can tell trouble from a bad query', async () => {
    rpcResult = { data: null, error: { message: 'bad gateway', code: '' }, status: 502 };
    await expect(searchAll('nas')).rejects.toMatchObject({ status: 502 });
  });

  it('does the same on the pre-migration path', async () => {
    rpcResult = { data: null, error: MISSING };
    failWith = 'TypeError: Failed to fetch';
    failStatus = 0;
    await expect(searchAll('nas')).rejects.toMatchObject({ name: 'ApiError', status: 0 });
    failStatus = 503;
    await expect(searchAll('nas')).rejects.toMatchObject({ status: 503 });
  });
});

describe('searchAll before the migration is applied', () => {
  beforeEach(() => {
    rpcResult = { data: null, error: MISSING };
  });

  it('falls back to full-text reads of notes and docs, skipping trash', async () => {
    await searchAll('nas dis');
    expect(calls.map((c) => c.table).sort()).toEqual(['docs', 'notes']);
    for (const c of calls) {
      expect(c.ops).toContainEqual(['is', ['trashed_at', null]]);
      expect(c.ops).toContainEqual([
        'textSearch',
        ['fts', '(nas) & (dis:*)', { config: 'simple' }],
      ]);
    }
  });

  it('keeps the workspace in the fallback reads', async () => {
    await searchAll('nas', { workspace: 'w1' });
    for (const c of calls) expect(c.ops).toContainEqual(['eq', ['workspace_id', 'w1']]);
  });

  it.each([MISSING.code, ''])(
    'uses scoped local search for a folder RPC that returns 404 (%s)',
    async (code) => {
      rpcResult = { data: null, error: { ...MISSING, code }, status: 404 };
      const updated_at = '2026-01-01T00:00:00Z';
      const folders = [
        parseFolder({ id: 'f1', updated_at }),
        parseFolder({ id: 'child', parent_id: 'f1', updated_at }),
        parseFolder({ id: 'f2', updated_at }),
      ];
      const notes = ['f1', 'child', 'f2'].map((id) => ({
        id,
        title: 'NAS',
        body: 'disks',
        folder_id: id,
        updated_at,
      }));
      const found = await searchWithFallback({
        offline: false,
        server: () => searchAll('nas', { folder: 'f1' }),
        local: () =>
          searchRows('nas', { notes: notes.filter(folderFilter('f1', folders)), docs: [] }, 10),
      });
      expect(found.offline).toBe(true);
      expect(found.results.map((r) => r.id).sort()).toEqual(['child', 'f1']);
      expect(calls).toHaveLength(0);
    },
  );

  it('adds no workspace filter without a scope', async () => {
    await searchAll('nas');
    for (const c of calls) expect(c.ops.some(([op]) => op === 'eq')).toBe(false);
  });

  it('never widens a scoped search on a server without workspaces', async () => {
    noWorkspaceColumn = true;
    rows = { notes: [{ id: 'n1', title: 'nas', body: '', updated_at: '2026-01-01T00:00:00Z' }] };
    await expect(searchAll('nas', { workspace: 'w1' })).rejects.toMatchObject({ code: '42703' });
    expect(calls).toHaveLength(2);
    expect((await searchAll('nas')).map((r) => r.id)).toEqual(['n1']);
  });

  it('also falls back on the Postgres undefined_function code', async () => {
    rpcResult = { data: null, error: { message: 'x', code: '42883' } };
    await searchAll('nas');
    expect(calls).toHaveLength(2);
  });

  it('ranks by title hits then recency, with tags, pinned and marked snippets', async () => {
    rows = {
      notes: [
        {
          id: 'n1',
          title: 'Groceries',
          body: 'buy nas cable',
          updated_at: '2026-01-02T00:00:00Z',
          pinned: false,
          note_tags: [],
        },
        {
          id: 'n2',
          title: 'NAS',
          body: 'disks',
          updated_at: '2026-01-01T00:00:00Z',
          pinned: true,
          note_tags: [{ tags: { name: 'lab' } }, { tags: { name: 'home' } }],
        },
      ],
      docs: [
        {
          id: 'd1',
          title: 'Backups',
          body: 'pg_dump to the nas',
          updated_at: '2026-01-03T00:00:00Z',
          doc_tags: [],
        },
      ],
    };
    const out = await searchAll('nas');
    expect(out.map((r) => [r.kind, r.id])).toEqual([
      ['note', 'n2'],
      ['doc', 'd1'],
      ['note', 'n1'],
    ]);
    expect(out[0]).toMatchObject({ pinned: true, tags: ['home', 'lab'], snippet: 'disks' });
    expect(out[1]!.snippet).toBe('pg_dump to the nas');
  });

  it('cuts the merged list to the limit and throws read errors', async () => {
    rows = {
      notes: Array.from({ length: 5 }, (_, i) => ({
        id: `n${i}`,
        title: 'nas',
        body: '',
        updated_at: `2026-01-0${i + 1}T00:00:00Z`,
      })),
    };
    expect(await searchAll('nas', { limit: 2 })).toHaveLength(2);
    failWith = 'boom';
    await expect(searchAll('nas')).rejects.toThrow('boom');
  });
});
