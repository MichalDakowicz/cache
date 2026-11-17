import { afterEach, describe, expect, it, vi } from 'vitest';
import { withTimeout } from './timedFetch';

afterEach(() => vi.useRealTimers());

const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });

describe('withTimeout', () => {
  it('aborts a request the server never answers', async () => {
    vi.useFakeTimers();
    const pending = withTimeout(hanging, 1000)('https://x.example');
    const caught = pending.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await caught).toBe('aborted');
  });

  it('lets an answer through and keeps the caller signal working', async () => {
    const ok = vi.fn(async () => new Response('ok'));
    const res = await withTimeout(ok as unknown as typeof fetch, 1000)('https://x.example');
    expect(await res.text()).toBe('ok');
    const own = new AbortController();
    const pending = withTimeout(hanging, 60_000)('https://x.example', { signal: own.signal });
    const caught = pending.catch((e: Error) => e.message);
    own.abort();
    expect(await caught).toBe('aborted');
  });

  it('lets go of the caller signal once the request has finished', async () => {
    const own = new AbortController();
    const add = vi.spyOn(own.signal, 'addEventListener');
    const remove = vi.spyOn(own.signal, 'removeEventListener');
    const ok = vi.fn(async () => new Response('ok'));
    await withTimeout(ok as unknown as typeof fetch, 1000)('https://x.example', {
      signal: own.signal,
    });
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0]?.[1]);
  });
});
