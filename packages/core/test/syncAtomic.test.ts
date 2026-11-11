import { describe, expect, it } from 'vitest';
import type { NewOp } from '../src/sync/coalesce';
import { createSyncEngine } from '../src/sync/engine';
import type { LocalStore } from '../src/sync/localStore';
import { createMemoryStore } from '../src/sync/memoryStore';
import { stampOffline } from '../src/sync/offlineStamp';
import { settle } from '../src/sync/pushSettle';
import type { ServerRow } from '../src/sync/types';
import { createFakeServer, harnessWithNote } from './syncFake';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A store whose queue reads take a moment: a read-then-write on it can be overtaken by typing. */
const slowReads = (inner: LocalStore, ms = 15): LocalStore => ({
  ...inner,
  getQueue: async () => {
    const queue = await inner.getQueue();
    await sleep(ms);
    return queue;
  },
});

const op = (body: string): NewOp => ({
  table: 'notes',
  id: 'n1',
  kind: 'update',
  patch: { body },
  baseUpdatedAt: 'u',
  baseBody: 'a',
  at: 't',
});

describe('the offline stamp and settle are one store step', () => {
  it('keeps typing that folds into an op while the offline stamp is being put on it', async () => {
    const store = createMemoryStore();
    await store.enqueue(op('x'));
    const stamping = stampOffline(slowReads(store));
    await sleep(20);
    await store.enqueue(op('xy'));
    await stamping;
    const [queued, ...rest] = await store.getQueue();
    expect(rest).toEqual([]);
    expect(queued).toMatchObject({ patch: { body: 'xy' }, madeOffline: true });
  });

  it('keeps typing that folds into a later op while an earlier one settles', async () => {
    const store = createMemoryStore();
    const sent = await store.enqueue(op('a'));
    await store.enqueue(op('b'), { busySeq: sent.seq });
    const row = { id: 'n1', updated_at: 'S', body: 'a' } as ServerRow;
    const settling = settle(slowReads(store), sent, row);
    await sleep(5);
    await store.enqueue(op('bb'));
    await settling;
    const [queued, ...rest] = await store.getQueue();
    expect(rest).toEqual([]);
    expect(queued).toMatchObject({ patch: { body: 'bb' }, baseBody: 'a', baseUpdatedAt: 'S' });
  });
});

async function conflicted(store: LocalStore) {
  const server = createFakeServer();
  server.seed('notes', { id: 'n1', body: 'a\nb', title: 'a' });
  let tick = 0;
  const engine = createSyncEngine({
    store,
    remote: server.remote,
    now: () => new Date(Date.UTC(2026, 10, 11, 12, 0, tick++)),
  });
  await engine.pull();
  await engine.update('notes', 'n1', { body: 'x\nb' });
  server.external('notes', 'n1', { body: 'y\nb' }, 'dev-1');
  await engine.syncNow();
  return { server, engine };
}

describe('resolve with the text that was shown', () => {
  it('applies the shown text, and the server ends up with exactly it', async () => {
    const { server, engine } = await conflicted(createMemoryStore());
    expect(await engine.resolve('notes', 'n1', { body: 'x\ny', from: 'x\nb' })).toBe('x\ny');
    await engine.syncNow();
    expect(server.get('notes', 'n1')?.body).toBe('x\ny');
  });

  it('keeps what was typed on top of the shown text instead of replacing it', async () => {
    const { server, engine } = await conflicted(createMemoryStore());
    await engine.update('notes', 'n1', { body: 'x\ny\ntyped' });
    expect(await engine.resolve('notes', 'n1', { body: 'x\ny', from: 'x\nb' })).toBe('x\ny\ntyped');
    await engine.syncNow();
    expect(server.get('notes', 'n1')?.body).toBe('x\ny\ntyped');
  });

  it('applies exactly the picked text when nothing was typed, with no `from`', async () => {
    const { engine } = await conflicted(createMemoryStore());
    await engine.update('notes', 'n1', { body: 'later' });
    expect(await engine.resolve('notes', 'n1', { body: 'picked' })).toBe('picked');
  });

  it('does not drop typing saved while the choice is being applied', async () => {
    const store = createMemoryStore();
    const { engine } = await conflicted(slowReads(store));
    await engine.update('notes', 'n1', { body: 'x1\nb' });
    const resolving = engine.resolve('notes', 'n1', 'mine');
    await sleep(5);
    await engine.update('notes', 'n1', { body: 'x2\nb' });
    await resolving;
    expect((await store.getQueue()).map((o) => o.patch.body)).toEqual(['x2\nb']);
  });

  it('is exact for a checklist: the line kept on this computer is byte for byte the same', async () => {
    const s = await harnessWithNote('Shop\n- [x] Rice\n- [ ] Oat');
    await s.engine.update('notes', 'n1', { body: 'Shop\n- [x] Rice\n- [ ] Oat milk' });
    s.server.external('notes', 'n1', { body: 'Shop\n- [x] Rice\n- [ ] Oats' }, 'dev-1');
    await s.engine.syncNow();
    await s.engine.resolve('notes', 'n1', 'mine');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.body).toBe('Shop\n- [x] Rice\n- [ ] Oat milk');
  });
});
