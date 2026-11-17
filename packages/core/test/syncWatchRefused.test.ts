import { describe, expect, it, vi } from 'vitest';
import { watchRefused } from '../src/sync/watchRefused';
import type { SyncEngine } from '../src/sync/engineTypes';
import type { LocalStore } from '../src/sync/localStore';
import type { QueuedOp } from '../src/sync/types';

const op = (seq: number, id: string, extra: Partial<QueuedOp> = {}): QueuedOp => ({
  seq,
  table: 'notes',
  id,
  kind: 'update',
  patch: { body: 'x' },
  baseUpdatedAt: null,
  baseBody: null,
  at: '2026-11-11T10:00:00Z',
  state: 'parked-failed',
  ...extra,
});

function harness(queue: QueuedOp[]) {
  let failing = true;
  let notify = () => {};
  const engine = {
    subscribe: (fn: () => void) => {
      notify = fn;
      return () => {
        notify = () => {};
      };
    },
    status: () => ({ failing }),
  } as unknown as SyncEngine;
  const store = { getQueue: async () => queue } as unknown as LocalStore;
  const onRefused = vi.fn();
  const stop = watchRefused({ engine, store }, onRefused);
  return {
    onRefused,
    stop,
    fire: async () => {
      notify();
      await new Promise((r) => setTimeout(r, 0));
    },
    setFailing: (value: boolean) => {
      failing = value;
    },
  };
}

describe('watchRefused', () => {
  it('tells once per refused op, one entry per row', async () => {
    const h = harness([op(1, 'a'), op(2, 'a'), op(3, 'b')]);
    await h.fire();
    expect(h.onRefused).toHaveBeenCalledOnce();
    expect(h.onRefused.mock.calls[0]?.[0]).toEqual([
      { table: 'notes', id: 'a' },
      { table: 'notes', id: 'b' },
    ]);
    await h.fire();
    expect(h.onRefused).toHaveBeenCalledOnce();
  });

  it('says nothing while the engine is not failing', async () => {
    const h = harness([op(1, 'a')]);
    h.setFailing(false);
    await h.fire();
    expect(h.onRefused).not.toHaveBeenCalled();
  });

  it('tells again about a refusal that comes back after the failing state cleared', async () => {
    const h = harness([op(1, 'a')]);
    await h.fire();
    h.setFailing(false);
    await h.fire();
    h.setFailing(true);
    await h.fire();
    expect(h.onRefused).toHaveBeenCalledTimes(2);
  });

  it('leaves out a refused op that carries no text', async () => {
    const h = harness([op(1, 'a', { patch: { pinned: true } })]);
    await h.fire();
    expect(h.onRefused).not.toHaveBeenCalled();
  });

  it('stops listening', async () => {
    const h = harness([op(1, 'a')]);
    h.stop();
    await h.fire();
    expect(h.onRefused).not.toHaveBeenCalled();
  });
});
