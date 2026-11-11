import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDraft, writeDraft } from '../docs/draft';
import { settleDraft, type DraftKeeperDeps } from './draftKeeper';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

function fake(durable: boolean) {
  let waiting = true;
  let notify: () => void = () => undefined;
  const stop = vi.fn();
  const deps: DraftKeeperDeps = {
    durable: () => durable,
    pending: async () => waiting,
    subscribe: (fn) => {
      notify = fn;
      return stop;
    },
  };
  return {
    deps,
    stop,
    reached: () => {
      waiting = false;
      notify();
    },
  };
}

describe('settleDraft', () => {
  it('removes the draft at once when the copy is durable', () => {
    writeDraft('note', 'n1', 'typed', null);
    settleDraft(fake(true).deps, 'note', 'n1', 'typed');
    expect(readDraft('note', 'n1')?.body ?? null).toBeNull();
  });

  it('keeps the draft of a memory-only copy until the row reached the server', async () => {
    writeDraft('note', 'n1', 'typed', null);
    const f = fake(false);
    settleDraft(f.deps, 'note', 'n1', 'typed');
    await Promise.resolve();
    expect(readDraft('note', 'n1')?.body ?? null).toBe('typed');
    f.reached();
    await vi.waitFor(() => expect(readDraft('note', 'n1')?.body ?? null).toBeNull());
    expect(f.stop).toHaveBeenCalled();
  });

  it('leaves a newer draft alone', async () => {
    writeDraft('note', 'n1', 'newer', null);
    const f = fake(false);
    settleDraft(f.deps, 'note', 'n1', 'typed');
    f.reached();
    await vi.waitFor(() => expect(f.stop).toHaveBeenCalled());
    expect(readDraft('note', 'n1')?.body ?? null).toBe('newer');
  });

  it('keeps the draft when the row cannot be read', async () => {
    writeDraft('doc', 'd1', 'typed', null);
    const f = fake(false);
    f.deps.pending = () => Promise.reject(new Error('closed'));
    settleDraft(f.deps, 'doc', 'd1', 'typed');
    await Promise.resolve();
    await Promise.resolve();
    expect(readDraft('doc', 'd1')?.body ?? null).toBe('typed');
  });
});

describe('settleDraft keepers', () => {
  it('keeps one watcher per row: a newer save replaces the earlier one', async () => {
    writeDraft('note', 'k1', 'a', null);
    const first = fake(false);
    const second = fake(false);
    settleDraft(first.deps, 'note', 'k1', 'a');
    settleDraft(second.deps, 'note', 'k1', 'ab');
    expect(first.stop).toHaveBeenCalledOnce();
    expect(second.stop).not.toHaveBeenCalled();
    writeDraft('note', 'k1', 'ab', null);
    second.reached();
    await vi.waitFor(() => expect(readDraft('note', 'k1')).toBeNull());
  });

  it('keeps separate watchers for different rows', () => {
    const one = fake(false);
    const two = fake(false);
    settleDraft(one.deps, 'note', 'k2', 'a');
    settleDraft(two.deps, 'doc', 'k2', 'a');
    expect(one.stop).not.toHaveBeenCalled();
    expect(two.stop).not.toHaveBeenCalled();
  });
});
