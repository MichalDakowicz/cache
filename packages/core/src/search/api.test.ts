import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { table: string; ops: [string, unknown[]][] }[] = [];
let rows: Record<string, unknown[]> = {};
let failWith: string | null = null;

vi.mock('../auth', () => ({
  getClient: () => ({
    from(table: string) {
      const call = { table, ops: [] as [string, unknown[]][] };
      calls.push(call);
      const q: Record<string, unknown> = {};
      for (const op of ['select', 'is', 'textSearch', 'order', 'limit']) {
        q[op] = (...args: unknown[]) => {
          call.ops.push([op, args]);
          return q;
        };
      }
      q.then = (done: (r: unknown) => unknown) =>
        done(
          failWith
            ? { data: null, error: { message: failWith } }
            : { data: rows[table] ?? [], error: null },
        );
      return q;
    },
  }),
}));

import { searchAll } from './api';

beforeEach(() => {
  calls.length = 0;
  rows = {};
  failWith = null;
});

describe('searchAll', () => {
  it('does not touch the server for an empty query', async () => {
    expect(await searchAll('  ')).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('queries notes and docs full-text with a prefix tsquery, skipping trash', async () => {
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

  it('can be limited to one kind', async () => {
    await searchAll('nas', { kinds: ['note'] });
    expect(calls.map((c) => c.table)).toEqual(['notes']);
  });

  it('maps rows to typed results ranked by title hits, then recency', async () => {
    rows = {
      notes: [
        { id: 'n1', title: 'Groceries', body: 'buy nas cable', updated_at: '2026-01-02T00:00:00Z' },
        { id: 'n2', title: 'NAS', body: 'disks', updated_at: '2026-01-01T00:00:00Z' },
      ],
      docs: [
        {
          id: 'd1',
          title: 'Backups',
          body: 'pg_dump to the nas',
          updated_at: '2026-01-03T00:00:00Z',
        },
      ],
    };
    const out = await searchAll('nas');
    expect(out.map((r) => [r.kind, r.id])).toEqual([
      ['note', 'n2'],
      ['doc', 'd1'],
      ['note', 'n1'],
    ]);
    expect(out[0]).toMatchObject({
      title: 'NAS',
      snippet: 'disks',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    expect(out[1]!.snippet).toBe('pg_dump to the nas');
  });

  it('cuts the merged list to the limit', async () => {
    rows = {
      notes: Array.from({ length: 5 }, (_, i) => ({
        id: `n${i}`,
        title: 'nas',
        body: '',
        updated_at: `2026-01-0${i + 1}T00:00:00Z`,
      })),
    };
    expect(await searchAll('nas', { limit: 2 })).toHaveLength(2);
  });

  it('throws the server message on error', async () => {
    failWith = 'boom';
    await expect(searchAll('nas')).rejects.toThrow('boom');
  });
});
