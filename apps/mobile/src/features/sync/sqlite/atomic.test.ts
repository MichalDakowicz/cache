import type { NewOp } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { openSqliteStore } from './store';
import { openNodeDriver } from './testDriver';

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

describe('queue steps on the SQLite store', () => {
  it('parks an op and records its conflict together, whatever is typed at the same time', async () => {
    const store = await openSqliteStore(openNodeDriver());
    const first = await store.enqueue(op('a'));
    await Promise.all([
      store.mutateQueue((queue) => {
        const cur = queue.find((q) => q.seq === first.seq);
        return cur
          ? {
              put: [{ ...cur, state: 'parked-conflict' as const }],
              putConflict: {
                table: 'notes' as const,
                id: 'n1',
                mine: 'a',
                theirs: 't',
                base: null,
                theirsUpdatedAt: 'u2',
                editedBy: null,
                mineOffline: false,
                at: 't',
              },
            }
          : {};
      }),
      store.enqueue(op('b', { origin: 'other' })),
    ]);
    const queue = await store.getQueue();
    expect(queue.map((q) => q.patch.body)).toEqual(['a', 'b']);
    expect(queue[0]?.state).toBe('parked-conflict');
    expect((await store.getConflicts()).map((c) => c.id)).toEqual(['n1']);
  });

  it('folds a burst of saves into one op, in the order they were made', async () => {
    const store = await openSqliteStore(openNodeDriver());
    await Promise.all(Array.from({ length: 25 }, (_, i) => store.enqueue(op(`text ${i}`))));
    const queue = await store.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]?.patch.body).toBe('text 24');
  });

  it('leaves the queue as it was when a plan throws, and works on afterwards', async () => {
    const store = await openSqliteStore(openNodeDriver());
    await store.enqueue(op('a'));
    await expect(
      store.mutateQueue((queue) => {
        if (queue.length) throw new Error('plan failed');
        return {};
      }),
    ).rejects.toThrow('plan failed');
    expect((await store.getQueue()).map((q) => q.patch.body)).toEqual(['a']);
    await store.enqueue(op('ab'));
    expect((await store.getQueue()).map((q) => q.patch.body)).toEqual(['ab']);
  });

  it('survives a reopen of the same file', async () => {
    const driver = openNodeDriver();
    const first = await openSqliteStore({ ...driver, close: async () => undefined });
    await first.enqueue(op('kept'));
    await first.putRows('notes', [{ id: 'n1', updated_at: 'u', body: 'row' }]);
    first.close?.();
    const again = await openSqliteStore(driver);
    expect((await again.getQueue()).map((q) => q.patch.body)).toEqual(['kept']);
    expect(await again.getRow('notes', 'n1')).toMatchObject({ body: 'row' });
  });
});
