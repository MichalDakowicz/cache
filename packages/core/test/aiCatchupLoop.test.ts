import { describe, expect, it, vi } from 'vitest';
import { indexLockHeld, runCatchup, withIndexLock } from '../src/ai/indexing/catchupLoop';

describe('runCatchup', () => {
  it('asks again until nothing remains', async () => {
    const left = [20, 12, 0];
    const step = vi.fn(() => Promise.resolve({ embedded: 8, remaining: left.shift() ?? 0 }));
    await runCatchup(step, () => true);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('stops quietly when a step fails', async () => {
    const step = vi
      .fn()
      .mockResolvedValueOnce({ embedded: 8, remaining: 9 })
      .mockRejectedValue(new Error('503'));
    await expect(runCatchup(step, () => true)).resolves.toBeUndefined();
    expect(step).toHaveBeenCalledTimes(2);
  });

  it('stops when a batch makes no progress', async () => {
    const stuck = vi.fn(() => Promise.resolve({ embedded: 0, remaining: 3 }));
    await runCatchup(stuck, () => true);
    expect(stuck).toHaveBeenCalledTimes(2);
  });

  it('never calls back to back forever when the server keeps answering the same', async () => {
    const calls = vi.fn(() => Promise.resolve({ embedded: 0, remaining: 5 }));
    await runCatchup(calls, () => true);
    expect(calls.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('keeps going while the waiting count drops, even when none counted as embedded', async () => {
    const left = [9, 6, 6];
    const step = vi.fn(() => Promise.resolve({ embedded: 0, remaining: left.shift() ?? 0 }));
    await runCatchup(step, () => true);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('stops at once when nothing remains', async () => {
    const step = vi.fn(() => Promise.resolve({ embedded: 0, remaining: 0 }));
    await runCatchup(step, () => true);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it('stops between batches once it may no longer run', async () => {
    let go = true;
    const step = vi.fn(() => {
      go = false;
      return Promise.resolve({ embedded: 8, remaining: 9 });
    });
    await runCatchup(step, () => go);
    expect(step).toHaveBeenCalledTimes(1);
    await runCatchup(step, () => false);
    expect(step).toHaveBeenCalledTimes(1);
  });
});

describe('withIndexLock', () => {
  const locks = (granted: boolean) => ({
    request: vi.fn(
      async (_n: string, _o: { ifAvailable: true }, cb: (l: unknown) => Promise<void> | void) => {
        await cb(granted ? {} : null);
      },
    ),
  });

  it('runs under the lock without waiting for it', async () => {
    const l = locks(true);
    const run = vi.fn(() => Promise.resolve());
    await withIndexLock(run, l);
    expect(l.request.mock.calls[0]?.slice(0, 2)).toEqual(['cache-ai-index', { ifAvailable: true }]);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does nothing when another tab holds the lock', async () => {
    const run = vi.fn(() => Promise.resolve());
    await withIndexLock(run, locks(false));
    expect(run).not.toHaveBeenCalled();
  });

  it('just runs when the browser has no locks', async () => {
    const run = vi.fn(() => Promise.resolve());
    await withIndexLock(run, undefined);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('indexLockHeld', () => {
  it('sees the index lock held by any tab', async () => {
    const held = [{ name: 'other' }, { name: 'cache-ai-index' }];
    expect(await indexLockHeld({ query: async () => ({ held }) })).toBe(true);
  });

  it('is false when another lock is held or none', async () => {
    expect(await indexLockHeld({ query: async () => ({ held: [{ name: 'x' }] }) })).toBe(false);
    expect(await indexLockHeld({ query: async () => ({}) })).toBe(false);
  });

  it('is false when the browser cannot be asked or the ask fails', async () => {
    expect(await indexLockHeld(undefined)).toBe(false);
    expect(await indexLockHeld({})).toBe(false);
    expect(
      await indexLockHeld({
        query: () => Promise.reject(new Error('x')),
      }),
    ).toBe(false);
  });
});
