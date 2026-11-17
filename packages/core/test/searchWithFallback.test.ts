import { ApiError } from '../src/request';
import type { SearchResult } from '../src/search/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchWithFallback, serverTrouble } from '../src/search/withFallback';

const hit = (id: string): SearchResult => ({
  kind: 'note',
  id,
  title: id,
  snippet: '',
  updatedAt: '2026-11-01T00:00:00Z',
  pinned: false,
  tags: [],
  rank: 1,
});

afterEach(() => vi.useRealTimers());

describe('serverTrouble', () => {
  it('is a network error or any 5xx, not a refusal', () => {
    expect(serverTrouble(new ApiError('x', 0, ''))).toBe(true);
    expect(serverTrouble(new TypeError('Failed to fetch'))).toBe(true);
    expect(serverTrouble(new ApiError('x', 500, ''))).toBe(true);
    expect(serverTrouble(new ApiError('x', 503, ''))).toBe(true);
    expect(serverTrouble(new ApiError('x', 400, ''))).toBe(false);
    expect(serverTrouble(new ApiError('x', 401, ''))).toBe(false);
    expect(serverTrouble(new Error('boom'))).toBe(false);
  });
});

describe('searchWithFallback', () => {
  const local = () => Promise.resolve([hit('local')]);

  it('uses the server when it answers', async () => {
    const found = await searchWithFallback({
      offline: false,
      server: () => Promise.resolve([hit('server')]),
      local,
    });
    expect(found.offline).toBe(false);
    expect(found.results.map((r) => r.id)).toEqual(['server']);
  });

  it('goes straight to this device when already offline', async () => {
    const server = vi.fn();
    const found = await searchWithFallback({ offline: true, server, local });
    expect(server).not.toHaveBeenCalled();
    expect(found).toEqual({ results: [hit('local')], offline: true, meaning: false });
  });

  it('passes on that meaning took part when this device says so', async () => {
    const found = await searchWithFallback({
      offline: true,
      server: vi.fn(),
      local: () => Promise.resolve({ results: [hit('local')], meaning: true }),
    });
    expect(found).toEqual({ results: [hit('local')], offline: true, meaning: true });
  });

  it.each([new ApiError('down', 0, ''), new ApiError('bad gateway', 502, '')])(
    'falls back on %s',
    async (error) => {
      const found = await searchWithFallback({
        offline: false,
        server: () => Promise.reject(error),
        local,
      });
      expect(found).toEqual({ results: [hit('local')], offline: true, meaning: false });
    },
  );

  it('takes a copy that answers at once, without a promise', async () => {
    const found = await searchWithFallback({
      offline: false,
      server: () => Promise.reject(new ApiError('down', 503, '')),
      local: () => [hit('here')],
    });
    expect(found).toEqual({ results: [hit('here')], offline: true, meaning: false });
  });

  it('does not fall back on a refusal or a bad query', async () => {
    await expect(
      searchWithFallback({
        offline: false,
        server: () => Promise.reject(new ApiError('bad', 400, '')),
        local,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('falls back after 3 s and ignores the late answer', async () => {
    vi.useFakeTimers();
    let answer: (r: SearchResult[]) => void = () => undefined;
    const server = () => new Promise<SearchResult[]>((r) => (answer = r));
    const pending = searchWithFallback({ offline: false, server, local });
    await vi.advanceTimersByTimeAsync(2999);
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ results: [hit('local')], offline: true, meaning: false });
    answer([hit('late')]);
  });

  it('does not wait out the timer when the server is quick', async () => {
    vi.useFakeTimers();
    await searchWithFallback({ offline: false, server: () => Promise.resolve([]), local });
    expect(vi.getTimerCount()).toBe(0);
  });
});
