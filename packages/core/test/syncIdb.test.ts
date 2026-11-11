import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { deleteIdbStore, openIdbStore } from '../src/sync/idbStore';
import type { NewOp } from '../src/sync/coalesce';

let n = 0;
const dbName = () => `cache-test-${++n}`;

const op = (over: Partial<NewOp> & Pick<NewOp, 'kind'>): NewOp => ({
  table: 'notes',
  id: 'n1',
  patch: {},
  baseUpdatedAt: 'u1',
  baseBody: null,
  at: 'now',
  ...over,
});

describe('IndexedDB store', () => {
  it('round-trips rows, replaces a snapshot and deletes rows', async () => {
    const store = await openIdbStore(dbName());
    await store.putRows('notes', [
      { id: 'a', updated_at: 'u1', body: 'one' },
      { id: 'b', updated_at: 'u1', body: 'two' },
    ]);
    expect(await store.getRow('notes', 'a')).toMatchObject({ body: 'one' });
    expect(await store.getRow('docs', 'a')).toBeNull();
    await store.deleteRows('notes', ['a']);
    expect((await store.getRows('notes')).map((r) => r.id)).toEqual(['b']);
    await store.replaceRows('notes', [{ id: 'c', updated_at: 'u2', body: 'three' }]);
    expect((await store.getRows('notes')).map((r) => r.id)).toEqual(['c']);
    store.close?.();
  });

  it('numbers ops in order and coalesces on enqueue', async () => {
    const store = await openIdbStore(dbName());
    const first = await store.enqueue(op({ kind: 'update', patch: { body: 'a' }, baseBody: 'x' }));
    const folded = await store.enqueue(
      op({ kind: 'update', patch: { body: 'ab' }, baseUpdatedAt: 'u2', baseBody: 'a' }),
    );
    expect(folded.seq).toBe(first.seq);
    expect(await store.getQueue()).toHaveLength(1);
    expect((await store.getQueue())[0]).toMatchObject({
      patch: { body: 'ab' },
      baseUpdatedAt: 'u1',
      baseBody: 'x',
    });

    const other = await store.enqueue(op({ kind: 'create', id: 'n2', patch: { body: 'z' } }));
    expect(other.seq).toBeGreaterThan(first.seq);
    await store.enqueue(op({ kind: 'update', id: 'n2', patch: { pinned: true } }));
    expect((await store.getQueue())[1]?.patch).toEqual({ body: 'z', pinned: true });
    const gone = await store.enqueue(op({ kind: 'delete', id: 'n2' }));
    expect(gone.seq).toBe(0);
    expect((await store.getQueue()).map((o) => o.id)).toEqual(['n1']);
    store.close?.();
  });

  it('appends behind the op being pushed and updates or removes ops', async () => {
    const store = await openIdbStore(dbName());
    const busy = await store.enqueue(op({ kind: 'update', patch: { body: 'a' } }));
    await store.enqueue(op({ kind: 'update', patch: { body: 'b' } }), { busySeq: busy.seq });
    const queue = await store.getQueue();
    expect(queue).toHaveLength(2);
    await store.updateOp({ ...busy, state: 'parked-failed' });
    expect((await store.getQueue())[0]?.state).toBe('parked-failed');
    await store.removeOp(busy.seq);
    await store.updateOp({ ...busy, attempts: 9 });
    expect(await store.getQueue()).toHaveLength(1);
    store.close?.();
  });

  it('keeps conflicts and meta, and wipe clears everything', async () => {
    const store = await openIdbStore(dbName());
    await store.putConflict({
      table: 'docs',
      id: 'd',
      mine: 'm',
      theirs: 't',
      base: null,
      theirsUpdatedAt: 'u',
      editedBy: null,
      mineOffline: false,
      at: 'now',
    });
    await store.setMeta('lastSyncedAt', '2026-11-11');
    await store.putRows('docs', [{ id: 'd', updated_at: 'u' }]);
    await store.enqueue(op({ kind: 'update', patch: { pinned: true } }));
    expect(await store.getConflicts()).toHaveLength(1);
    expect(await store.getMeta<string>('lastSyncedAt')).toBe('2026-11-11');
    expect(await store.getMeta('missing')).toBeUndefined();

    await store.removeConflict('docs', 'd');
    expect(await store.getConflicts()).toEqual([]);
    await store.putConflict({
      table: 'docs',
      id: 'd',
      mine: 'm',
      theirs: 't',
      base: null,
      theirsUpdatedAt: 'u',
      editedBy: null,
      mineOffline: false,
      at: 'now',
    });
    await store.wipe();
    expect(await store.getRows('docs')).toEqual([]);
    expect(await store.getQueue()).toEqual([]);
    expect(await store.getConflicts()).toEqual([]);
    expect(await store.getMeta('lastSyncedAt')).toBeUndefined();
    store.close?.();
  });

  it('survives a reopen and disappears with deleteIdbStore', async () => {
    const name = dbName();
    const first = await openIdbStore(name);
    await first.putRows('notes', [{ id: 'a', updated_at: 'u', body: 'kept' }]);
    first.close?.();
    const again = await openIdbStore(name);
    expect(await again.getRow('notes', 'a')).toMatchObject({ body: 'kept' });
    await deleteIdbStore(name);
    const fresh = await openIdbStore(name);
    expect(await fresh.getRows('notes')).toEqual([]);
    fresh.close?.();
  });
});
