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

  it('does not bring back a failed text once a newer one was already written', async () => {
    let fail: (() => void) | undefined;
    const seen: string[] = [];
    const write = vi.fn(async (b: string) => {
      seen.push(b);
      if (b === 'old')
        await new Promise<void>((_, reject) => {
          fail = () => reject(new Error('no'));
        });
    });
    const saver = createDebouncedSaver(write, 300, () => undefined);
    saver.set('old');
    const first = saver.flush();
    saver.set('new');
    const second = saver.flush();
    await Promise.resolve();
    fail?.();
    await Promise.all([first, second]);
    expect(saver.peek()).toBeNull();
    await saver.flush();
    expect(seen).toEqual(['old', 'new']);
  });
});

describe('createDebouncedSaver, text already saved', () => {
  it('does not write text equal to what the note held when it opened', async () => {
    const write = vi.fn(async () => undefined);
    const saver = createDebouncedSaver(write, 300, undefined, 'same');
    saver.set('same');
    await saver.flush();
    expect(write).not.toHaveBeenCalled();
    expect(saver.busy()).toBe(false);
  });

  it('does not write the text it just wrote again', async () => {
    const write = vi.fn(async () => undefined);
    const saver = createDebouncedSaver(write, 300);
    saver.set('a');
    await saver.flush();
    saver.set('a');
    await saver.flush();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('writes again after a failure', async () => {
    const write = vi
      .fn<(body: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('disk'))
      .mockResolvedValue(undefined);
    const saver = createDebouncedSaver(write, 300, () => undefined);
    saver.set('a');
    await saver.flush();
    await saver.flush();
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('writes text that went back to an older version once a newer one came in', async () => {
    const write = vi.fn(async () => undefined);
    const saver = createDebouncedSaver(write, 300, undefined, 'old');
    saver.known('theirs');
    saver.set('old');
    await saver.flush();
    expect(write).toHaveBeenCalledWith('old');
  });

  it('writes a revert to the saved text made while a newer text was being written', async () => {
    let finish: (() => void) | undefined;
    const seen: string[] = [];
    const write = vi.fn(async (b: string) => {
      seen.push(b);
      if (b === 'B') await new Promise<void>((resolve) => (finish = resolve));
    });
    const saver = createDebouncedSaver(write, 300, undefined, 'A');
    saver.set('B');
    const first = saver.flush();
    saver.set('A');
    const second = saver.flush();
    await Promise.resolve();
    finish?.();
    await Promise.all([first, second]);
    expect(seen).toEqual(['B', 'A']);
    expect(saver.busy()).toBe(false);
  });
});
