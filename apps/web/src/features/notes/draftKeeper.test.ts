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
    writeDraft('note', 'n1', 'typed');
    settleDraft(fake(true).deps, 'note', 'n1', 'typed');
    expect(readDraft('note', 'n1')).toBeNull();
  });

  it('keeps the draft of a memory-only copy until the row reached the server', async () => {
    writeDraft('note', 'n1', 'typed');
    const f = fake(false);
    settleDraft(f.deps, 'note', 'n1', 'typed');
    await Promise.resolve();
    expect(readDraft('note', 'n1')).toBe('typed');
    f.reached();
    await vi.waitFor(() => expect(readDraft('note', 'n1')).toBeNull());
    expect(f.stop).toHaveBeenCalled();
  });

  it('leaves a newer draft alone', async () => {
    writeDraft('note', 'n1', 'newer');
    const f = fake(false);
    settleDraft(f.deps, 'note', 'n1', 'typed');
    f.reached();
    await vi.waitFor(() => expect(f.stop).toHaveBeenCalled());
    expect(readDraft('note', 'n1')).toBe('newer');
  });

  it('keeps the draft when the row cannot be read', async () => {
    writeDraft('doc', 'd1', 'typed');
    const f = fake(false);
    f.deps.pending = () => Promise.reject(new Error('closed'));
    settleDraft(f.deps, 'doc', 'd1', 'typed');
    await Promise.resolve();
    await Promise.resolve();
    expect(readDraft('doc', 'd1')).toBe('typed');
  });
});
