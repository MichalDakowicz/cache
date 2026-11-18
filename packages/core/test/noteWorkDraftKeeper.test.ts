import { describe, expect, it, vi } from 'vitest';
import { cancelKeepers, settleDraft, type KeeperDeps } from '../src/noteWork/draftKeeper';

const deps = (durable: boolean) => {
  let waiting = true;
  const listeners = new Set<() => void>();
  const d: KeeperDeps = {
    durable: () => durable,
    pending: async () => waiting,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
  return {
    d,
    listeners,
    sent: () => {
      waiting = false;
      listeners.forEach((l) => l());
    },
  };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('settleDraft', () => {
  it('clears at once when the copy survives a restart', () => {
    const clear = vi.fn();
    settleDraft(deps(true).d, 'a', () => true, clear);
    expect(clear).toHaveBeenCalledOnce();
  });

  it('keeps a newer draft even when the copy survives a restart', () => {
    const clear = vi.fn();
    settleDraft(deps(true).d, 'a', () => false, clear);
    expect(clear).not.toHaveBeenCalled();
  });

  it('keeps the draft until the row has nothing left to send', async () => {
    const clear = vi.fn();
    const w = deps(false);
    settleDraft(w.d, 'b', () => true, clear);
    await tick();
    expect(clear).not.toHaveBeenCalled();
    w.sent();
    await tick();
    expect(clear).toHaveBeenCalledOnce();
  });

  it('leaves a newer draft of the same row alone', async () => {
    const clear = vi.fn();
    const w = deps(false);
    settleDraft(w.d, 'c', () => false, clear);
    w.sent();
    await tick();
    expect(clear).not.toHaveBeenCalled();
  });

  it('stops watching when the copy is forgotten', async () => {
    const clear = vi.fn();
    const w = deps(false);
    settleDraft(w.d, 'd', () => true, clear);
    cancelKeepers();
    w.sent();
    await tick();
    expect(clear).not.toHaveBeenCalled();
    expect(w.listeners.size).toBe(0);
  });
});
