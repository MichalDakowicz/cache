import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession } from './session';

const rows = vi.hoisted(() => ({ listRows: vi.fn(), insertRows: vi.fn() }));
vi.mock('./rows', () => rows);
vi.mock('../auth', () => ({ getClient: () => ({}) }));

import { addEnvEntries } from './envs';

const session = {} as SecretSession;

describe('addEnvEntries', () => {
  beforeEach(() => {
    rows.listRows.mockReset();
    rows.insertRows.mockReset();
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
