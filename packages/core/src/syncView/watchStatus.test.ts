import type { SyncEngine, SyncStatus } from '../sync/index';
import { describe, expect, it, vi } from 'vitest';
import { UNKNOWN, watchStatus, type SyncView } from './watchStatus';

function fakeEngine(unsynced: () => Promise<number>) {
  let status: SyncStatus = UNKNOWN.status;
  const listeners = new Set<() => void>();
  const engine = {
    status: () => status,
    unsyncedRows: () =>
      unsynced().then((n) =>
        Array.from({ length: n }, (_, i) => ({ table: 'notes', id: `n${i}` })),
      ),
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  } as unknown as SyncEngine;
  return {
    engine,
    listeners,
    change(over: Partial<SyncStatus>, notify = true) {
      status = { ...status, ...over };
      if (notify) listeners.forEach((l) => l());
    },
  };
}

describe('watchStatus', () => {
  it('reports the first read and every change', async () => {
    const fake = fakeEngine(() => Promise.resolve(2));
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    expect(views[0]).toMatchObject({ waiting: 2, status: { offline: false } });
    fake.change({ offline: true });
    await vi.waitFor(() => expect(views.at(-1)?.status.offline).toBe(true));
  });

  it('still reports the status when counting waiting edits fails, keeping the last count', async () => {
    let fail = false;
    const fake = fakeEngine(() => (fail ? Promise.reject(new Error('idb')) : Promise.resolve(3)));
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    fail = true;
    fake.change({ offline: true });
    await vi.waitFor(() => expect(views).toHaveLength(2));
    expect(views[1]).toMatchObject({ waiting: 3, status: { offline: true } });
  });

  it('falls back to the ready ops when there is no earlier count', async () => {
    const fake = fakeEngine(() => Promise.reject(new Error('idb')));
    fake.change({ pending: 4 }, false);
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    expect(views[0]?.waiting).toBe(4);
  });

  it('drops an answer that a newer read overtook', async () => {
    const resolvers: ((n: number) => void)[] = [];
    const fake = fakeEngine(() => new Promise<number>((r) => resolvers.push(r)));
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    fake.change({ pending: 1 });
    expect(resolvers).toHaveLength(2);
    resolvers[1]!(1);
    resolvers[0]!(9);
    await vi.waitFor(() => expect(views).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(views).toEqual([
      { status: expect.objectContaining({ pending: 1 }), waiting: 1, refused: [], conflicted: [] },
    ]);
  });

  it('stops listening and reporting when stopped', async () => {
    const fake = fakeEngine(() => Promise.resolve(1));
    const views: SyncView[] = [];
    const stop = watchStatus(fake.engine, (v) => views.push(v));
    stop();
    expect(fake.listeners.size).toBe(0);
    await new Promise((r) => setTimeout(r, 0));
    expect(views).toHaveLength(0);
  });
});

describe('watchStatus refused rows', () => {
  const row = { table: 'notes', id: 'n1' } as const;

  it('reads the refused rows only while the engine reports refused edits', async () => {
    const fake = fakeEngine(() => Promise.resolve(1));
    const refusedRows = vi.fn(() => Promise.resolve([row]));
    Object.assign(fake.engine, { refusedRows });
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    expect(views[0]?.refused).toEqual([]);
    expect(refusedRows).not.toHaveBeenCalled();
    fake.change({ refused: 1 });
    await vi.waitFor(() => expect(views).toHaveLength(2));
    expect(views[1]?.refused).toEqual([row]);
  });

  it('keeps the last refused rows when reading them fails', async () => {
    const fake = fakeEngine(() => Promise.resolve(1));
    let fail = false;
    Object.assign(fake.engine, {
      refusedRows: () => (fail ? Promise.reject(new Error('idb')) : Promise.resolve([row])),
    });
    fake.change({ refused: 1 }, false);
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    fail = true;
    fake.change({ pending: 1 });
    await vi.waitFor(() => expect(views).toHaveLength(2));
    expect(views[1]?.refused).toEqual([row]);
  });
});

describe('watchStatus conflicted rows', () => {
  const row = { table: 'docs', id: 'd1' } as const;

  it('reads the conflicted rows only while the engine reports conflicts', async () => {
    const fake = fakeEngine(() => Promise.resolve(1));
    const conflicts = vi.fn(() => Promise.resolve([{ ...row, mine: 'a', theirs: 'b' }]));
    Object.assign(fake.engine, { conflicts });
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    expect(views[0]?.conflicted).toEqual([]);
    expect(conflicts).not.toHaveBeenCalled();
    fake.change({ conflicts: 1 });
    await vi.waitFor(() => expect(views).toHaveLength(2));
    expect(views[1]?.conflicted).toEqual([row]);
  });

  it('counts items, not ops: two edits of one note wait as one', async () => {
    const fake = fakeEngine(() => Promise.resolve(1));
    Object.assign(fake.engine, { unsynced: () => Promise.resolve(2) });
    const views: SyncView[] = [];
    watchStatus(fake.engine, (v) => views.push(v));
    await vi.waitFor(() => expect(views).toHaveLength(1));
    expect(views[0]?.waiting).toBe(1);
  });
});
