import type { SyncEngine, SyncStatus } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import { UNKNOWN, watchStatus, type SyncView } from './watchStatus';

function fakeEngine(unsynced: () => Promise<number>) {
  let status: SyncStatus = UNKNOWN.status;
  const listeners = new Set<() => void>();
  const engine = {
    status: () => status,
    unsynced,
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
    expect(views).toEqual([{ status: expect.objectContaining({ pending: 1 }), waiting: 1 }]);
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
