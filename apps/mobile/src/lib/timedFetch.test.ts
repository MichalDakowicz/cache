import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHARE_CONFIG_TIMEOUT_MS, shareFetch, withTimeout } from './timedFetch';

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

describe('shareFetch', () => {
  it('gives up on the config after 3 s, and on nothing else that soon', async () => {
    vi.useFakeTimers();
    const aborted: string[] = [];
    vi.stubGlobal('fetch', (input: string, init: RequestInit) => {
      init.signal?.addEventListener('abort', () => aborted.push(input));
      return new Promise<Response>(() => undefined);
    });
    void shareFetch('https://a.test/config.json');
    void shareFetch('https://a.test/auth/v1/token');
    await vi.advanceTimersByTimeAsync(SHARE_CONFIG_TIMEOUT_MS);
    expect(aborted).toEqual(['https://a.test/config.json']);
    vi.unstubAllGlobals();
  });
});
