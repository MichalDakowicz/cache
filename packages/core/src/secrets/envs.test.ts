import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession } from './session';

const rows = vi.hoisted(() => ({
  listRows: vi.fn(),
  insertRows: vi.fn(),
  getRow: vi.fn(),
  updateRow: vi.fn(),
}));
vi.mock('./rows', () => rows);
vi.mock('../auth', () => ({ getClient: () => ({}) }));

import { addEnvEntries, listTrashedEnvs, patchEnvEntry, restoreEnvEntry, restorePos } from './envs';

const session = {} as SecretSession;

describe('addEnvEntries', () => {
  beforeEach(() => {
    rows.listRows.mockReset();
    rows.insertRows.mockReset();
    rows.getRow.mockReset();
    rows.updateRow.mockReset();
  });

  it('inserts every line after the last position in one request', async () => {
    rows.listRows.mockResolvedValue([{ id: 'a', pos: 4, type: 'blank' }]);
    rows.insertRows.mockImplementation(async (_s, _t, payloads) => payloads);
    const lines = [
      { type: 'comment' as const, text: '# x' },
      {
        type: 'entry' as const,
        key: 'A',
        value: 'fake-value-1',
        quote: '' as const,
        exported: false,
      },
    ];
    await addEnvEntries(session, 'f1', lines);
    expect(rows.insertRows).toHaveBeenCalledTimes(1);
    const [, table, payloads, parent] = rows.insertRows.mock.calls[0] as unknown[];
    expect(table).toBe('env_entries');
    expect((payloads as { pos: number }[]).map((p) => p.pos)).toEqual([5, 6]);
    expect(parent).toEqual({ column: 'file_id', id: 'f1' });
  });

  it('does nothing for no lines', async () => {
    expect(await addEnvEntries(session, 'f1', [])).toEqual([]);
    expect(rows.listRows).not.toHaveBeenCalled();
  });
});

const kv = (key: string, value: string) => ({
  type: 'entry' as const,
  key,
  value,
  quote: '' as const,
  exported: false,
});

describe('addEnvEntries with skipKnownKeys', () => {
  beforeEach(() => {
    rows.listRows.mockReset();
    rows.insertRows.mockReset();
    rows.insertRows.mockImplementation(async (_s, _t, payloads) => payloads);
  });

  it('reads the position from the server and never makes a second line for a key', async () => {
    rows.listRows.mockResolvedValue([{ id: 'a', pos: 9, ...kv('A', 'fake-value-1') }]);
    const out = await addEnvEntries(
      session,
      'f1',
      [
        { type: 'comment', text: '# a' },
        kv('A', 'fake-value-2'),
        kv('B', 'fake-value-3'),
        kv('B', 'fake-value-4'),
      ],
      { skipKnownKeys: true },
    );
    expect(out.map((l) => (l.type === 'entry' ? l.key : l.type))).toEqual(['B']);
    const payloads = rows.insertRows.mock.calls[0]?.[2] as { pos: number }[];
    expect(payloads.map((x) => x.pos)).toEqual([10]);
  });

  it('inserts nothing when every key is known', async () => {
    rows.listRows.mockResolvedValue([{ id: 'a', pos: 0, ...kv('A', 'fake-value-1') }]);
    expect(await addEnvEntries(session, 'f1', [kv('A', 'x')], { skipKnownKeys: true })).toEqual([]);
    expect(rows.insertRows).not.toHaveBeenCalled();
  });
});

describe('restorePos', () => {
  it('goes between the old neighbours', () => {
    expect(restorePos([{ pos: 0 }, { pos: 1 }], 1)).toBe(0.5);
  });
  it('goes before a newer line that took its position', () => {
    expect(restorePos([{ pos: 0 }, { pos: 5 }], 5)).toBe(2.5);
  });
  it('keeps its position at the end, and goes first when nothing is before', () => {
    expect(restorePos([{ pos: 0 }], 4)).toBe(4);
    expect(restorePos([{ pos: 3 }], 1)).toBe(2);
    expect(restorePos([], 7)).toBe(7);
  });
  it('restoreEnvEntry inserts at the position that keeps order', async () => {
    rows.listRows.mockResolvedValue([{ pos: 0 }, { pos: 1 }]);
    rows.insertRows.mockImplementation(async (_s, _t, payloads) => payloads);
    await restoreEnvEntry(session, 'f1', kv('K', 'fake-value-1'), 1);
    expect((rows.insertRows.mock.calls.at(-1)?.[2] as { pos: number }[])[0]?.pos).toBe(0.5);
  });
});

describe('patchEnvEntry', () => {
  beforeEach(() => {
    rows.getRow.mockReset();
    rows.updateRow.mockReset();
  });

  it('changes only the named part of the line as it is now', async () => {
    rows.getRow.mockResolvedValue({
      id: 'e1',
      createdAt: '',
      updatedAt: '',
      pos: 3,
      ...kv('KEY', 'fake-newer'),
      masked: true,
      exported: true,
    });
    rows.updateRow.mockImplementation(async (_s, _t, _id, payload) => payload);
    await patchEnvEntry(session, 'e1', { key: 'RENAMED' });
    expect(rows.updateRow.mock.calls[0]?.[3]).toEqual({
      type: 'entry',
      key: 'RENAMED',
      value: 'fake-newer',
      quote: '',
      exported: true,
      masked: true,
      pos: 3,
    });
  });
  it('is null when the line is gone', async () => {
    rows.getRow.mockResolvedValue(null);
    expect(await patchEnvEntry(session, 'e1', { value: 'x' })).toBeNull();
    expect(rows.updateRow).not.toHaveBeenCalled();
  });
});

describe('listTrashedEnvs', () => {
  type Parent = { id: string } | undefined;
  const serve = (files: Record<string, { id: string; name: string }[] | Error>) =>
    rows.listRows.mockImplementation(async (_s, table, parent: Parent, scope = 'live') => {
      if (table === 'env_projects') {
        return scope === 'trashed'
          ? [{ id: 'gone', name: 'old', trashedAt: 't' }]
          : [{ id: 'live', name: 'matro', trashedAt: null }];
      }
      const found = files[parent?.id ?? ''] ?? [];
      if (found instanceof Error) throw found;
      return found;
    });

  beforeEach(() => rows.listRows.mockReset());

  it('lists a trashed project once, plus only the files deleted on their own', async () => {
    serve({ live: [{ id: 'a', name: '.env.production' }], gone: [{ id: 'b', name: '.env' }] });
    const { items, partial } = await listTrashedEnvs(session);
    expect(items.map((i) => [i.title, i.kind, i.projectTrashed])).toEqual([
      ['matro / .env.production', 'file', false],
      ['old', 'project', true],
      ['old / .env', 'file', true],
    ]);
    expect(partial).toBe(false);
    // only trashed files are ever asked for
    const fileReads = rows.listRows.mock.calls.filter((c) => c[1] === 'env_files');
    expect(fileReads.map((c) => c[3])).toEqual(['trashed', 'trashed']);
  });

  it('keeps what it could read when one project cannot be', async () => {
    serve({ live: new Error('offline') });
    const { items, partial } = await listTrashedEnvs(session);
    expect(items.map((i) => i.title)).toEqual(['old']);
    expect(partial).toBe(true);
  });
});
