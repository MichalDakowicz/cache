import { describe, expect, it, vi } from 'vitest';
import { ApiError, type SearchResult } from '@cache/core';
import { searchWithFallback } from './searchWithFallback';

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

describe('searchWithFallback', () => {
  it('asks the server when online', async () => {
    const found = await searchWithFallback({
      server: async () => [hit('s')],
      local: () => [hit('l')],
      offline: false,
    });
    expect(found).toEqual({ results: [hit('s')], offline: false });
  });

  it('answers from the phone without asking when offline', async () => {
    const server = vi.fn(async () => [hit('s')]);
    const found = await searchWithFallback({ server, local: () => [hit('l')], offline: true });
    expect(server).not.toHaveBeenCalled();
    expect(found.offline).toBe(true);
  });

  it('falls back when the server fails or is slow', async () => {
    const failing = await searchWithFallback({
      server: async () => {
        throw new ApiError('down', 503, '');
      },
      local: () => [hit('l')],
      offline: false,
    });
    expect(failing.results[0]?.id).toBe('l');
    const slow = await searchWithFallback({
      server: () => new Promise(() => undefined),
      local: () => [hit('l')],
      offline: false,
      slowMs: 5,
    });
    expect(slow.offline).toBe(true);
  });

  it('rejects other failures', async () => {
    await expect(
      searchWithFallback({
        server: async () => {
          throw new ApiError('bad', 400, '');
        },
        local: () => [],
        offline: false,
      }),
    ).rejects.toThrow('bad');
  });
});
