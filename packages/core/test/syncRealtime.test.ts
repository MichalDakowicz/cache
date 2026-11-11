import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness, harnessWithNote } from './syncFake';

const client = { from: vi.fn() };
vi.mock('../src/auth', () => ({ getClient: () => client }));

import { createSupabaseRemote } from '../src/sync/remote';

describe('applyChange', () => {
  it('adds a row that was inserted elsewhere, with one read and no pull', async () => {
    const s = createHarness();
    s.server.seed('notes', { id: 'n2', body: 'new' });
    const seen = vi.fn();
    s.engine.subscribe(seen);
    await s.engine.applyChange('notes', { type: 'insert', id: 'n2' });
    expect((await s.engine.row('notes', 'n2'))?.body).toBe('new');
    expect(s.server.log).toEqual(['fetch']);
    expect(seen).toHaveBeenCalled();
  });

  it('takes the new version of an updated row', async () => {
    const s = await harnessWithNote('old');
    s.server.log.length = 0;
    s.server.external('notes', 'n1', { body: 'newer' });
    await s.engine.applyChange('notes', { type: 'update', id: 'n1' });
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('newer');
    expect(s.server.log).toEqual(['fetch']);
  });

  it('removes a deleted row without reading anything', async () => {
    const s = await harnessWithNote('old');
    s.server.log.length = 0;
    s.server.rows.notes.delete('n1');
    await s.engine.applyChange('notes', { type: 'delete', id: 'n1' });
    expect(await s.engine.row('notes', 'n1')).toBeNull();
    expect(s.server.log).toEqual([]);
  });

  it('removes a row that is gone by the time it is read', async () => {
    const s = await harnessWithNote('old');
    s.server.rows.notes.delete('n1');
    await s.engine.applyChange('notes', { type: 'update', id: 'n1' });
    expect(await s.engine.row('notes', 'n1')).toBeNull();
  });

  it('ignores a read that is older than the snapshot', async () => {
    const s = await harnessWithNote('old');
    const held = await s.store.getRow('notes', 'n1');
    if (!held) throw new Error('no row');
    await s.store.putRows('notes', [
      { ...held, body: 'from a push', updated_at: '2099-01-01T00:00:00+00:00' },
    ]);
    await s.engine.applyChange('notes', { type: 'update', id: 'n1' });
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('from a push');
  });

  it('does nothing while told it is offline', async () => {
    const s = createHarness();
    s.engine.setOffline(true);
    await s.engine.applyChange('notes', { type: 'insert', id: 'n2' });
    expect(s.server.log).toEqual([]);
  });
});

describe('pull pages by id', () => {
  interface Call {
    gt?: string;
    order?: string;
    limit?: number;
  }
  const calls: Call[] = [];
  const all = Array.from({ length: 2500 }, (_, i) => ({ id: String(i).padStart(5, '0') }));

  beforeEach(() => {
    calls.length = 0;
    client.from.mockImplementation(() => {
      const call: Call = {};
      calls.push(call);
      const builder = {
        select: () => builder,
        gt: (_col: string, value: string) => ((call.gt = value), builder),
        order: (col: string) => ((call.order = col), builder),
        limit: (n: number) => ((call.limit = n), builder),
        then: (resolve: (r: unknown) => void) =>
          resolve({
            data: all.filter((r) => call.gt === undefined || r.id > call.gt).slice(0, call.limit),
            error: null,
          }),
      };
      return builder;
    });
  });

  it('asks for the next page after the last id of the previous one', async () => {
    const rows = await createSupabaseRemote().pull('notes');
    expect(rows).toHaveLength(2500);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2500);
    expect(calls).toEqual([
      { order: 'id', limit: 1000 },
      { gt: '00999', order: 'id', limit: 1000 },
      { gt: '01999', order: 'id', limit: 1000 },
    ]);
  });
});
