import { describe, expect, it, vi } from 'vitest';
import { createSaveQueue } from './saveQueue';

describe('createSaveQueue', () => {
  it('keeps the body pending after a failed save and retries it', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined);
    const onError = vi.fn();
    const queue = createSaveQueue(save, onError);
    queue.set('hello');
    await queue.flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(queue.hasPending()).toBe(true);
    await queue.flush();
    expect(save).toHaveBeenLastCalledWith('hello');
    expect(queue.hasPending()).toBe(false);
  });

  it('does not overwrite text typed while the failed save was running', async () => {
    let fail: (e: Error) => void = () => undefined;
    const save = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, reject) => (fail = reject)))
      .mockResolvedValue(undefined);
    const queue = createSaveQueue(save, () => undefined);
    queue.set('one');
    const first = queue.flush();
    await Promise.resolve();
    queue.set('two');
    fail(new Error('down'));
    await first;
    await queue.flush();
    expect(save).toHaveBeenLastCalledWith('two');
  });
});

describe('createSaveQueue retries', () => {
  it('retries a failed save on its own and tells the user once', async () => {
    vi.useFakeTimers();
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(undefined);
    const onError = vi.fn();
    const queue = createSaveQueue(save, onError);
    queue.set('hello');
    await queue.flush();
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(queue.hasPending()).toBe(false);
    await vi.advanceTimersByTimeAsync(60000);
    expect(save).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('retries immediately on retryNow and saves the newest text', async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined);
    const queue = createSaveQueue(save, () => undefined);
    queue.set('old');
    await queue.flush();
    queue.set('new');
    queue.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenLastCalledWith('new');
    expect(save).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
