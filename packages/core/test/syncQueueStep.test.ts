import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { NewOp } from '../src/sync/coalesce';
import { openIdbStore } from '../src/sync/idbStore';
import type { LocalStore } from '../src/sync/localStore';
import { createMemoryStore } from '../src/sync/memoryStore';
import { resolveConflict } from '../src/sync/resolve';
import type { SyncConflict } from '../src/sync/types';

let n = 0;
const stores: [string, () => Promise<LocalStore>][] = [
  ['memory store', async () => createMemoryStore()],
  ['IndexedDB store', () => openIdbStore(`cache-step-${++n}`)],
];

const op = (body: string, over: Partial<NewOp> = {}): NewOp => ({
  table: 'notes',
  id: 'n1',
  kind: 'update',
  patch: { body },
  baseUpdatedAt: 'u1',
  baseBody: 'base',
  at: 'now',
  origin: 'tab',
  ...over,
});

const conflict = (over: Partial<SyncConflict> = {}): SyncConflict => ({
  table: 'notes',
  id: 'n1',
  mine: 'mine text',
  theirs: 'their text',
  base: 'base',
  theirsUpdatedAt: 'u2',
  editedBy: null,
  mineOffline: false,
  at: 't',
  ...over,
});

const own = { origin: 'tab', setBase: async () => undefined };

describe.each(stores)('one queue step on the %s', (_name, open) => {
  it('parks an op and records its conflict together, whatever is typed at the same time', async () => {
    const store = await open();
    const first = await store.enqueue(op('a'));
    await Promise.all([
      store.mutateQueue((queue) => {
        const cur = queue.find((q) => q.seq === first.seq);
        return cur
          ? { put: [{ ...cur, state: 'parked-conflict' }], putConflict: conflict({ mine: 'a' }) }
          : {};
      }),
      store.enqueue(op('b', { origin: 'other' })),
    ]);
    const queue = await store.getQueue();
    expect(queue.map((q) => q.patch.body)).toContain('b');
    expect(queue.find((q) => q.seq === first.seq)?.state).toBe('parked-conflict');
    expect((await store.getConflicts()).map((c) => c.id)).toEqual(['n1']);
    store.close?.();
  });

  it('drops the resolved ops and the conflict in one step', async () => {
    const store = await open();
    const first = await store.enqueue(op('a', { state: 'parked-conflict' }));
    await store.putConflict(conflict());
    await store.mutateQueue(() => ({
      remove: [first.seq],
      removeConflict: { table: 'notes', id: 'n1' },
    }));
    expect(await store.getQueue()).toEqual([]);
    expect(await store.getConflicts()).toEqual([]);
    store.close?.();
  });

  it('queues the chosen text when a conflict has no parked op left', async () => {
    const store = await open();
    await store.putConflict(conflict());
    await resolveConflict(store, 'notes', 'n1', 'mine', own);
    const queue = await store.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      kind: 'update',
      patch: { body: 'mine text' },
      baseUpdatedAt: 'u2',
      baseBody: 'their text',
    });
    expect(await store.getConflicts()).toEqual([]);
    store.close?.();
  });

  it('queues nothing for the other side when no op is parked, and still clears the conflict', async () => {
    const store = await open();
    await store.putConflict(conflict());
    await resolveConflict(store, 'notes', 'n1', 'theirs', own);
    expect(await store.getQueue()).toEqual([]);
    expect(await store.getConflicts()).toEqual([]);
    store.close?.();
  });
});
