import { describe, expect, it, vi } from 'vitest';
import { createPendingSaver } from './pendingSaver';

const gate = () => {
  let open!: (ok: boolean) => void;
  const p = new Promise<boolean>((r) => (open = r));
  return { p, open };
};

describe('createPendingSaver', () => {
  it('saves only the latest text', async () => {
    const written: string[] = [];
    const s = createPendingSaver(async (b) => (written.push(b), true), 1000);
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
      return Promise.resolve(true);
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
    const s = createPendingSaver(async (b) => (written.push(b), ok), 1000);
    s.set('x');
    await s.flush();
    ok = true;
    await s.flush();
    await s.flush();
    expect(written).toEqual(['x', 'x']);
  });

  it('retries a write that throws', async () => {
    let calls = 0;
    const s = createPendingSaver(async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return true;
    }, 1000);
    s.set('x');
    await s.flush();
    await s.flush();
    expect(calls).toBe(2);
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
      return Promise.resolve(true);
    }, 1000);
    s.set('old');
    const a = s.flush();
    s.set('new');
    const b = s.flush();
    slow.open(false);
    await Promise.all([a, b]);
    await s.flush();
    expect(written).toEqual(['old', 'new']);
  });

  it('discard drops the pending text', async () => {
    const written: string[] = [];
    const s = createPendingSaver(async (b) => (written.push(b), true), 1000);
    s.set('x');
    s.discard();
    await s.flush();
    expect(written).toEqual([]);
  });
});

describe('createPendingSaver retries', () => {
  it('keeps retrying a failed save on the backoff until it lands', async () => {
    vi.useFakeTimers();
    const written: string[] = [];
    let ok = false;
    const s = createPendingSaver(async (b) => (written.push(b), ok), 600);
    s.set('x');
    await vi.advanceTimersByTimeAsync(600);
    await vi.advanceTimersByTimeAsync(2000);
    expect(written).toEqual(['x', 'x']);
    ok = true;
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toEqual(['x', 'x', 'x']);
    await vi.advanceTimersByTimeAsync(60000);
    expect(written).toHaveLength(3);
    vi.useRealTimers();
  });

  it('retryNow writes the newest text and never an older one', async () => {
    vi.useFakeTimers();
    const written: string[] = [];
    let ok = false;
    const s = createPendingSaver(async (b) => (written.push(b), ok), 600);
    s.set('old');
    await s.flush();
    s.set('new');
    ok = true;
    s.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toEqual(['old', 'new']);
    vi.useRealTimers();
  });
});
