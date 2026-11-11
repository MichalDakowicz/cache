import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { coalesce, type NewOp } from '../src/sync/coalesce';
import { createSyncEngine } from '../src/sync/engine';
import { openIdbStore } from '../src/sync/idbStore';
import type { LocalStore } from '../src/sync/localStore';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createMutex } from '../src/sync/status';
import type { QueuedOp } from '../src/sync/types';
import { createFakeServer } from './syncFake';

const day = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 10, 11, 12, 0, 0);
type Lock = <T>(fn: () => Promise<T>) => Promise<T>;

function engineOn(store: LocalStore, server: ReturnType<typeof createFakeServer>, lock?: Lock) {
  let tick = 0;
  return createSyncEngine({
    store,
    remote: server.remote,
    now: () => new Date(T0 + tick++ * 1000),
    ...(lock ? { lock } : {}),
  });
}

/** Two tabs of one device: one store, one server, two engines. */
async function twoTabs() {
  const store = createMemoryStore();
  const server = createFakeServer();
  server.seed('notes', { id: 'n1', body: 'one', title: 'one' });
  const a = engineOn(store, server);
  const b = engineOn(store, server);
  await a.pull();
  return { store, server, a, b };
}

describe('two tabs on one queue', () => {
  it("keeps each tab's typing in its own op", async () => {
    const { store, a, b } = await twoTabs();
    await b.update('notes', 'n1', { body: 'from b' });
    await a.update('notes', 'n1', { body: 'from a' });
    const queue = await store.getQueue();
    expect(queue.map((o) => o.patch.body)).toEqual(['from b', 'from a']);
    expect(new Set(queue.map((o) => o.origin)).size).toBe(2);
  });

  it("still folds a tab's own burst of saves", async () => {
    const { store, a } = await twoTabs();
    await a.update('notes', 'n1', { body: 'one!' });
    await a.update('notes', 'n1', { body: 'one!!' });
    expect(await store.getQueue()).toHaveLength(1);
  });

  it('never folds into an op queued by an older version (no origin)', () => {
    const legacy: QueuedOp = {
      seq: 1,
      table: 'notes',
      id: 'n1',
      kind: 'update',
      patch: { body: 'old' },
      baseUpdatedAt: 'u1',
      baseBody: 'x',
      at: 't',
    };
    const next: NewOp = {
      table: 'notes',
      id: 'n1',
      kind: 'update',
      patch: { body: 'new' },
      baseUpdatedAt: 'u1',
      baseBody: 'x',
      at: 't',
      origin: 'tab',
    };
    expect(coalesce([legacy], next).append).not.toBeNull();
  });

  it("records another tab's op under that tab, so its next save on the same line is no conflict", async () => {
    const { store, server, a, b } = await twoTabs();
    const stale = (await b.row('notes', 'n1'))?.base ?? undefined;
    await b.update('notes', 'n1', { body: 'from b' }, { base: stale });
    await a.syncNow();
    expect(server.get('notes', 'n1')?.body).toBe('from b');
    const keys = (await store.metaKeys('lastOwn:')).filter((k) => !k.startsWith('lastOwnSeen'));
    expect(keys).toHaveLength(1);
    await b.update('notes', 'n1', { body: 'from b again' }, { base: stale });
    await b.syncNow();
    expect(await b.conflicts()).toEqual([]);
    expect(server.get('notes', 'n1')?.body).toBe('from b again');
  });

  it('writes nothing for an op without an origin', async () => {
    const { store, a } = await twoTabs();
    await store.enqueue({
      table: 'notes',
      id: 'n1',
      kind: 'update',
      patch: { body: 'legacy' },
      baseUpdatedAt: (await store.getRow('notes', 'n1'))?.updated_at ?? null,
      baseBody: 'one',
      at: 't',
    });
    await a.syncNow();
    expect(await store.metaKeys('lastOwn:')).toEqual([]);
  });

  it('records its own landed save in the store, under its origin', async () => {
    const { store, server, a } = await twoTabs();
    await a.update('notes', 'n1', { body: 'from a' });
    await a.syncNow();
    const [key, ...rest] = await store.metaKeys('lastOwn:');
    expect(rest).toEqual([]);
    expect(key).toMatch(/^lastOwn:[0-9a-f]+:notes:n1$/);
    expect(await store.getMeta(key ?? '')).toEqual({
      updatedAt: server.get('notes', 'n1')?.updated_at,
      body: 'from a',
    });
  });

  it('forgets the entries of origins not seen for a week, and of origins with no record', async () => {
    const store = createMemoryStore();
    const base = { updatedAt: 'u', body: 'b' };
    await store.setMeta('lastOwn:dead:notes:n1', base);
    await store.setMeta('lastOwnSeen:dead', new Date(T0 - 8 * day).toISOString());
    await store.setMeta('lastOwn:live:notes:n1', base);
    await store.setMeta('lastOwnSeen:live', new Date(T0 - day).toISOString());
    await store.setMeta('lastOwn:ghost:notes:n2', base);
    const engine = engineOn(store, createFakeServer());
    engine.start();
    await vi.waitFor(async () => {
      const keys = await store.metaKeys('lastOwn');
      expect(keys.some((k) => k.includes('dead') || k.includes('ghost'))).toBe(false);
    });
    engine.stop();
    const keys = await store.metaKeys('lastOwn');
    expect(keys).toContain('lastOwn:live:notes:n1');
    expect(keys).toContain('lastOwnSeen:live');
  });
});

describe('store contract for resolve', () => {
  const stores: [string, () => Promise<LocalStore>][] = [
    ['memory', async () => createMemoryStore()],
    ['IndexedDB', () => openIdbStore(`cache-tabs-${Math.random()}`)],
  ];
  const op = (patch: Record<string, unknown>, id = 'n1'): NewOp => ({
    table: 'notes',
    id,
    kind: 'update',
    patch,
    baseUpdatedAt: 'u',
    baseBody: 'x',
    at: 't',
  });

  for (const [name, open] of stores) {
    it(`${name}: mutateQueue reads, drops, overwrites and appends in one step; meta keys can be listed and deleted`, async () => {
      const store = await open();
      const one = await store.enqueue(op({ body: '1' }));
      const two = await store.enqueue(op({ body: '2' }, 'n2'));
      const seen: number[] = [];
      const [added] = await store.mutateQueue((queue) => {
        seen.push(queue.length);
        return {
          remove: [one.seq],
          put: [{ ...two, madeOffline: true }],
          append: [op({ body: '3' })],
        };
      });
      expect(seen).toEqual([2]);
      expect(added?.seq).toBeGreaterThan(two.seq);
      expect((await store.getQueue()).map((o) => [o.patch.body, o.madeOffline])).toEqual([
        ['2', true],
        ['3', undefined],
      ]);
      expect(await store.mutateQueue(() => ({ remove: [two.seq] }))).toEqual([]);
      expect((await store.getQueue()).map((o) => o.patch.body)).toEqual(['3']);

      await store.setMeta('lastOwn:a:notes:1', 1);
      await store.setMeta('other', 2);
      expect(await store.metaKeys('lastOwn')).toEqual(['lastOwn:a:notes:1']);
      await store.deleteMeta('lastOwn:a:notes:1');
      expect(await store.metaKeys('lastOwn')).toEqual([]);
      store.close?.();
    });
  }
});

async function conflicted(lock?: Lock) {
  const store = createMemoryStore();
  const server = createFakeServer();
  server.seed('notes', { id: 'n1', body: 'a\nb', title: 'a' });
  const engine = engineOn(store, server, lock);
  await engine.pull();
  const stale = (await engine.row('notes', 'n1'))?.base;
  await engine.update('notes', 'n1', { body: 'x\nb' });
  server.external('notes', 'n1', { body: 'y\nb' }, 'dev-1');
  await engine.syncNow();
  return { store, server, engine, stale };
}

describe('resolve', () => {
  it('runs under the engine lock', async () => {
    const lock = createMutex();
    const { engine } = await conflicted(lock);
    let release = () => {};
    const held = lock(() => new Promise<void>((r) => (release = r)));
    let done = false;
    const resolving = engine.resolve('notes', 'n1', 'theirs').then(() => (done = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(false);
    expect(await engine.conflicts()).toHaveLength(1);
    release();
    await held;
    await resolving;
    expect(await engine.conflicts()).toEqual([]);
  });

  it('loses no typing when the swap fails', async () => {
    const { store, engine } = await conflicted();
    store.mutateQueue = async () => {
      throw new Error('disk full');
    };
    await expect(engine.resolve('notes', 'n1', 'mine')).rejects.toThrow('disk full');
    expect((await store.getQueue()).map((o) => o.state)).toEqual(['parked-conflict']);
    expect(await engine.conflicts()).toHaveLength(1);
  });

  it('takes their reminder along with their text', async () => {
    const { server, engine } = await conflicted();
    await engine.update('notes', 'n1', { remind_at: '2026-12-01T09:00:00Z' });
    await engine.resolve('notes', 'n1', 'theirs');
    await engine.syncNow();
    expect(server.get('notes', 'n1')?.body).toBe('y\nb');
    expect(server.get('notes', 'n1')?.remind_at ?? null).toBeNull();
  });

  it('keeps our reminder when our text is kept', async () => {
    const { server, engine } = await conflicted();
    await engine.update('notes', 'n1', { remind_at: '2026-12-01T09:00:00Z' });
    await engine.resolve('notes', 'n1', 'mine');
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({
      body: 'x\nb',
      remind_at: '2026-12-01T09:00:00Z',
    });
  });

  for (const choice of ['theirs', 'mine', 'both'] as const) {
    it(`${choice}: the next save builds on their version, not on an older editor base`, async () => {
      const { store, engine, stale } = await conflicted();
      const [conflict] = await engine.conflicts();
      await engine.resolve('notes', 'n1', choice);
      // the editor still holds the base it had before the clash
      const before = await store.getQueue();
      await store.mutateQueue(() => ({ remove: before.map((o) => o.seq) }));
      await engine.update('notes', 'n1', { body: 'later' }, { base: stale ?? undefined });
      const [queued] = await store.getQueue();
      expect(queued?.baseUpdatedAt).toBe(conflict?.theirsUpdatedAt);
      expect(queued?.baseBody).toBe('y\nb');
    });
  }
});

describe('status is current right after a change', () => {
  it('shows offline the moment it is set, and back online', async () => {
    const { engine } = await conflicted();
    engine.setOffline(true);
    expect(engine.status().offline).toBe(true);
    engine.setOffline(false);
    expect(engine.status().offline).toBe(false);
  });

  it('counts a parked conflict before the next op leaves', async () => {
    const store = createMemoryStore();
    const server = createFakeServer();
    server.seed('notes', { id: 'n1', body: 'a\nb', title: 'a' });
    server.seed('notes', { id: 'n2', body: 'q', title: 'q' });
    const engine = engineOn(store, server);
    await engine.pull();
    await engine.update('notes', 'n1', { body: 'x\nb' });
    await engine.update('notes', 'n2', { body: 'q2' });
    server.external('notes', 'n1', { body: 'y\nb' });
    // a status read that takes a moment, as on a busy IndexedDB
    const getConflicts = store.getConflicts;
    store.getConflicts = async () => {
      await new Promise((r) => setTimeout(r, 10));
      return getConflicts();
    };
    const seen: number[] = [];
    const update = server.remote.update;
    server.remote.update = async (...args) => {
      seen.push(engine.status().conflicts);
      return update(...args);
    };
    await engine.syncNow();
    expect(seen).toEqual([0, 1]);
  });
});
