import { describe, expect, it } from 'vitest';
import type { NewOp } from '../src/sync/coalesce';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createSyncEngine } from '../src/sync/engine';
import { createFakeServer } from './syncFake';

const op = (over: Partial<NewOp> & Pick<NewOp, 'kind'>): NewOp => ({
  table: 'notes',
  id: 'n1',
  patch: {},
  baseUpdatedAt: 'u1',
  baseBody: null,
  at: '2026-11-11T10:00:00.000Z',
  ...over,
});

describe('keep-out switch coalescing', () => {
  const flag = (value: boolean) => op({ kind: 'update', patch: { ai_excluded: value } });

  it('is never folded into a text op, nor a text op into it, but flips fold together', async () => {
    const store = createMemoryStore();
    await store.enqueue(op({ kind: 'update', patch: { body: 'a' }, baseBody: 'x' }));
    await store.enqueue(flag(true));
    await store.enqueue(flag(false));
    await store.enqueue(op({ kind: 'update', patch: { body: 'ab' }, baseBody: 'x' }));
    expect((await store.getQueue()).map((q) => q.patch)).toEqual([
      { body: 'a' },
      { ai_excluded: false },
      { body: 'ab' },
    ]);
  });
});

describe('keep-out switch push', () => {
  it('is sent even while a text edit of the row is parked', async () => {
    const store = createMemoryStore();
    const server = createFakeServer();
    let tick = 0;
    const engine = createSyncEngine({
      store,
      remote: server.remote,
      now: () => new Date(Date.UTC(2026, 10, 11, 12, 0, tick++)),
    });
    server.seed('notes', { id: 'n1', body: 'a\nb', title: 'a' });
    await engine.pull();
    await engine.update('notes', 'n1', { body: 'x\nb' });
    await engine.update('notes', 'n1', { ai_excluded: true });
    server.external('notes', 'n1', { body: 'y\nb' });
    await engine.syncNow();
    expect(await engine.conflicts()).toHaveLength(1);
    expect(server.get('notes', 'n1')?.ai_excluded).toBe(true);
    expect(server.get('notes', 'n1')?.body).toBe('y\nb');
    await engine.update('notes', 'n1', { ai_excluded: false });
    await engine.syncNow();
    expect(server.get('notes', 'n1')?.ai_excluded).toBe(false);
  });
});
