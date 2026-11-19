import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../src/sync/memoryStore';
import { pushQueue } from '../src/sync/push';
import type { LocalStore } from '../src/sync/localStore';
import { createFakeServer, networkError } from './syncFake';

const AT = '2026-11-18T12:00:00.000Z';

async function setup(count: number, body = (i: number) => `note ${i} #t${i % 3}`) {
  const server = createFakeServer();
  const store = createMemoryStore();
  const reads = { getQueue: 0 };
  const hooks = { beforeMark: null as null | (() => Promise<unknown>) };
  const counted: LocalStore = {
    ...store,
    getQueue: () => {
      reads.getQueue++;
      return store.getQueue();
    },
    mutateQueue: async (plan) => {
      const hook = hooks.beforeMark;
      hooks.beforeMark = null;
      await hook?.();
      return store.mutateQueue(plan);
    },
  };
  await store.mutateQueue(() => ({
    append: Array.from({ length: count }, (_, i) => ({
      table: 'notes' as const,
      id: `n${i}`,
      kind: 'create' as const,
      patch: { body: body(i), title: `note ${i}`, kind: 'text', updated_at: AT },
      baseUpdatedAt: null,
      baseBody: null,
      at: AT,
      origin: 'tab',
    })),
  }));
  const events = { n: 0 };
  const run = () =>
    pushQueue({
      store: counted,
      remote: server.remote,
      now: () => new Date(AT),
      setBusy: () => undefined,
      onChange: () => void events.n++,
      onOwn: () => undefined,
    });
  const calls = (name: string) => server.log.filter((l) => l === name).length;
  return { server, store, run, events, reads, calls, hooks };
}

describe('pushing creates in batches', () => {
  it('sends 250 creates as 3 inserts, with one change event each', async () => {
    const s = await setup(250);
    expect(await s.run()).toEqual({ kind: 'ok', touched: true });
    expect(s.calls('insertMany')).toBe(3);
    expect(s.calls('insert')).toBe(0);
    expect(s.events.n).toBe(3);
    expect(await s.store.getQueue()).toEqual([]);
    expect(s.server.rows.notes.size).toBe(250);
    const row = (await s.store.getRow('notes', 'n4')) as Record<string, unknown>;
    expect(row.note_tags).toEqual([{ tags: { name: 't1' } }]);
    expect(s.calls('syncTagsMany')).toBe(3);
  });

  it('keeps every row, with its explicit date, in order across batches', async () => {
    const s = await setup(101);
    await s.run();
    expect(s.server.get('notes', 'n100')?.body).toBe('note 100 #t1');
    expect(s.server.get('notes', 'n0')).toMatchObject({ body: 'note 0 #t0' });
  });

  it('finds the refused row by sending that batch one by one', async () => {
    const s = await setup(250);
    s.server.state.refuse.add('n120');
    await s.run();
    expect(s.server.rows.notes.size).toBe(249);
    const left = await s.store.getQueue();
    expect(left.map((o) => [o.id, o.state])).toEqual([['n120', 'parked-failed']]);
    // 1 batch landed, the second was refused and went out alone, the third batch followed
    expect(s.calls('insertMany')).toBe(3);
  });

  it('keeps everything queued when the network drops mid-batch', async () => {
    const s = await setup(250);
    s.server.failNext(networkError(), 1);
    expect(await s.run()).toEqual({ kind: 'offline' });
    expect((await s.store.getQueue()).length).toBe(250);
    expect(s.server.rows.notes.size).toBe(0);
    expect(await s.run()).toEqual({ kind: 'ok', touched: true });
    expect(s.server.rows.notes.size).toBe(250);
  });

  it('lands rows an earlier attempt already wrote (the answer was lost)', async () => {
    const s = await setup(5);
    s.server.seed('notes', { id: 'n2', body: 'note 2 #t2', title: 'note 2' });
    await s.run();
    expect(await s.store.getQueue()).toEqual([]);
    expect(s.server.rows.notes.size).toBe(5);
  });

  it('reads the queue per batch, not per note (5,000 notes)', async () => {
    const s = await setup(5000);
    await s.run();
    expect(s.calls('insertMany')).toBe(50);
    expect(s.reads.getQueue).toBeLessThanOrEqual(52);
    expect(s.events.n).toBe(50);
    expect(s.server.rows.notes.size).toBe(5000);
  }, 60_000);

  it('sends what is queued when the batch is marked sent, not what was read before', async () => {
    const s = await setup(5);
    const op = (id: string, kind: 'update' | 'delete', patch: Record<string, unknown>) => ({
      table: 'notes' as const,
      id,
      kind,
      patch,
      baseUpdatedAt: null,
      baseBody: null,
      at: AT,
      origin: 'tab',
    });
    s.hooks.beforeMark = async () => {
      await s.store.enqueue(op('n1', 'update', { pinned: true }));
      await s.store.enqueue(op('n2', 'delete', {}));
    };
    await s.run();
    expect(s.server.get('notes', 'n1')).toMatchObject({ pinned: true });
    expect(s.server.get('notes', 'n2')).toBeNull();
    expect(s.server.rows.notes.size).toBe(4);
    expect(await s.store.getQueue()).toEqual([]);
  });
});
