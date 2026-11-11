import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@cache/core';
import { readDraft } from '../docs/draft';
import { createPendingSaver } from './pendingSaver';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const gate = () => {
  let open!: (ok: boolean) => void;
  const p = new Promise<void>(
    (resolve, reject) => (open = (ok) => (ok ? resolve() : reject(new Error('down')))),
  );
  return { p, open };
};

describe('createPendingSaver', () => {
  it('saves only the latest text', async () => {
    const written: string[] = [];
    const s = createPendingSaver(async (b) => void written.push(b), 1000);
    s.set('a');
    s.set('ab');
    await s.flush();
    expect(written).toEqual(['ab']);
  });

  it('applies saves in order even when an earlier one is slow', async () => {
    const written: string[] = [];
    const slow = gate();
    let first = true;
    const s = createPendingSaver((b) => {
      written.push(b);
      if (first) {
        first = false;
        return slow.p;
      }
      return Promise.resolve();
    }, 1000);
    s.set('one');
    const a = s.flush();
    s.set('two');
    const b = s.flush();
    await Promise.resolve();
    expect(written).toEqual(['one']);
    slow.open(true);
    await Promise.all([a, b]);
    expect(written).toEqual(['one', 'two']);
  });

  it('keeps a failed save pending and retries it on the next flush', async () => {
    const written: string[] = [];
    let ok = false;
    const s = createPendingSaver(async (b) => {
      written.push(b);
      if (!ok) throw new TypeError('offline');
    }, 1000);
    s.set('x');
    await s.flush();
    ok = true;
    await s.flush();
    await s.flush();
    expect(written).toEqual(['x', 'x']);
  });

  it('does not resurrect a failed save over a newer one', async () => {
    const written: string[] = [];
    const slow = gate();
    let first = true;
    const s = createPendingSaver((b) => {
      written.push(b);
      if (first) {
        first = false;
        return slow.p;
      }
      return Promise.resolve();
    }, 1000);
    s.set('old');
    const a = s.flush();
    s.set('new');
    slow.open(false);
    await a;
    await s.flush();
    expect(written).toEqual(['old', 'new']);
  });
});

describe('createPendingSaver retries', () => {
  it('keeps retrying a network failure on the backoff until it lands, telling the user once', async () => {
    vi.useFakeTimers();
    const written: string[] = [];
    const onError = vi.fn();
    let ok = false;
    const s = createPendingSaver(
      async (b) => {
        written.push(b);
        if (!ok) throw new TypeError('offline');
      },
      600,
      { onError },
    );
    s.set('x');
    await vi.advanceTimersByTimeAsync(600);
    await vi.advanceTimersByTimeAsync(2000);
    expect(written).toEqual(['x', 'x']);
    ok = true;
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toEqual(['x', 'x', 'x']);
    await vi.advanceTimersByTimeAsync(60000);
    expect(written).toHaveLength(3);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('transient');
  });

  it('starts the backoff over after a success', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const s = createPendingSaver(async () => {
      calls += 1;
      if (calls <= 2) throw new TypeError('offline');
    }, 600);
    s.set('a');
    await vi.advanceTimersByTimeAsync(600);
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toBe(3);
    s.set('b');
    calls = 0;
    await vi.advanceTimersByTimeAsync(600);
    expect(calls).toBe(1);
  });

  it('retryNow writes the newest text and never an older one', async () => {
    vi.useFakeTimers();
    const written: string[] = [];
    let ok = false;
    const s = createPendingSaver(async (b) => {
      written.push(b);
      if (!ok) throw new TypeError('offline');
    }, 600);
    s.set('old');
    await s.flush();
    s.set('new');
    ok = true;
    s.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toEqual(['old', 'new']);
  });
});

describe('createPendingSaver permanent errors', () => {
  it('stops retrying, tells the user once and keeps the text as a draft', async () => {
    vi.useFakeTimers();
    const write = vi.fn().mockRejectedValue(new ApiError('no row', 406, 'PGRST116'));
    const onError = vi.fn();
    const onIdle = vi.fn();
    const s = createPendingSaver(write, 600, {
      draft: { kind: 'note', id: 'n1' },
      onError,
      onIdle,
    });
    s.set('keep me');
    await vi.advanceTimersByTimeAsync(600);
    await vi.advanceTimersByTimeAsync(120000);
    expect(write).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('permanent');
    expect(s.peek()).toBe('keep me');
    expect(readDraft('note', 'n1')?.body ?? null).toBe('keep me');
    expect(s.busy()).toBe(false);
    expect(onIdle).toHaveBeenCalled();
  });
});

describe('createPendingSaver drafts', () => {
  it('mirrors the unsaved text and removes it once a write lands', async () => {
    const s = createPendingSaver(async () => undefined, 600, { draft: { kind: 'doc', id: 'd1' } });
    s.set('typed');
    expect(readDraft('doc', 'd1')?.body ?? null).toBe('typed');
    await s.flush();
    expect(readDraft('doc', 'd1')?.body ?? null).toBeNull();
    expect(s.peek()).toBeNull();
  });

  it('keeps the draft while the write is failing', async () => {
    const s = createPendingSaver(
      async () => {
        throw new TypeError('offline');
      },
      600,
      { draft: { kind: 'note', id: 'n1' } },
    );
    s.set('typed');
    await s.flush();
    expect(readDraft('note', 'n1')?.body ?? null).toBe('typed');
    expect(s.peek()).toBe('typed');
    s.dispose();
  });

  it('writes what is pending when the page is leaving', async () => {
    const written: string[] = [];
    const s = createPendingSaver(async (b) => void written.push(b), 600);
    s.set('last words');
    s.leave();
    await s.flush();
    expect(written).toEqual(['last words']);
  });

  it('hands a saved draft to keepDraft instead of removing it', async () => {
    const keep = vi.fn();
    const s = createPendingSaver(async () => undefined, 600, {
      draft: { kind: 'note', id: 'n1' },
      keepDraft: keep,
    });
    s.set('typed');
    await s.flush();
    expect(keep).toHaveBeenCalledWith('typed');
    expect(readDraft('note', 'n1')?.body ?? null).toBe('typed');
    expect(s.peek()).toBeNull();
  });

  it('stores the draft with the base it was typed on', () => {
    const base = { updatedAt: 't1', body: 'old' };
    const s = createPendingSaver(async () => undefined, 600, {
      draft: { kind: 'note', id: 'n1', base: () => base },
    });
    s.set('typed');
    expect(readDraft('note', 'n1')).toEqual({ body: 'typed', base });
    s.dispose();
  });

  it('writes no draft while it is not allowed (the copy was wiped)', () => {
    const s = createPendingSaver(async () => undefined, 600, {
      draft: { kind: 'note', id: 'n1', allowed: () => false },
    });
    s.set('typed');
    expect(readDraft('note', 'n1')).toBeNull();
    expect(s.peek()).toBe('typed');
    s.dispose();
  });
});
