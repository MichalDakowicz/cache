import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRetryLoop, retryDelay } from './retryLoop';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('retryDelay', () => {
  it('backs off 2, 5, 10 s and then stays at 30 s', () => {
    expect([0, 1, 2, 3, 4, 9].map(retryDelay)).toEqual([2000, 5000, 10000, 30000, 30000, 30000]);
  });
});

describe('createRetryLoop', () => {
  it('retries on the backoff until the save goes through, then stops', async () => {
    let waiting = true;
    let calls = 0;
    const run = vi.fn(async () => {
      calls += 1;
      if (calls === 3) waiting = false;
    });
    const loop = createRetryLoop(run, () => waiting);
    loop.failed();
    await vi.advanceTimersByTimeAsync(1999);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10000);
    expect(run).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(120000);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('does not stack timers when failures are reported repeatedly', async () => {
    const run = vi.fn(async () => undefined);
    const loop = createRetryLoop(run, () => true);
    loop.failed();
    loop.failed();
    await vi.advanceTimersByTimeAsync(2000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('retries at once on now() and ignores it when nothing is pending', async () => {
    let waiting = true;
    const run = vi.fn(async () => {
      waiting = false;
    });
    const loop = createRetryLoop(run, () => waiting);
    loop.failed();
    loop.now();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    loop.now();
    await vi.advanceTimersByTimeAsync(60000);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('createRetryLoop reset and stop', () => {
  it('starts the backoff over after a success, and stop drops the timer', async () => {
    vi.useFakeTimers();
    let waiting = true;
    const run = vi.fn(async () => undefined);
    const loop = createRetryLoop(run, () => waiting);
    loop.failed();
    await vi.advanceTimersByTimeAsync(2000);
    loop.failed();
    loop.reset();
    loop.stop();
    await vi.advanceTimersByTimeAsync(60000);
    expect(run).toHaveBeenCalledTimes(1);
    waiting = true;
    loop.failed();
    await vi.advanceTimersByTimeAsync(2000);
    expect(run).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
