import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDebouncedSaver } from './debouncedSaver';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createDebouncedSaver', () => {
  it('saves the last text after a pause in typing', async () => {
    const write = vi.fn(async () => undefined);
    const saver = createDebouncedSaver(write, 300);
    saver.set('a');
    saver.set('ab');
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('ab');
    expect(saver.busy()).toBe(false);
  });

  it('flush saves at once and in order', async () => {
    const seen: string[] = [];
    const saver = createDebouncedSaver(async (b) => void seen.push(b), 300);
    saver.set('one');
    await saver.flush();
    saver.set('two');
    await saver.flush();
    expect(seen).toEqual(['one', 'two']);
  });

  it('keeps a failed text pending and says so once per failure', async () => {
    const onError = vi.fn();
    let fail = true;
    const write = vi.fn(async () => {
      if (fail) throw new Error('no');
    });
    const saver = createDebouncedSaver(write, 300, onError);
    saver.set('x');
    await saver.flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(saver.peek()).toBe('x');
    fail = false;
    await saver.flush();
    expect(saver.peek()).toBeNull();
  });

  it('does not bring back a failed text over a newer one', async () => {
    const write = vi.fn(async (b: string) => {
      if (b === 'old') throw new Error('no');
    });
    const saver = createDebouncedSaver(write, 300);
    saver.set('old');
    const flushing = saver.flush();
    saver.set('new');
    await flushing;
    expect(saver.peek()).toBe('new');
  });
});
