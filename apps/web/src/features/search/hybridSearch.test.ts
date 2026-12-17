import { ApiError, type SearchResult } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import { hybridSearch } from './hybridSearch';
import { searchWithFallback } from '@cache/core';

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

describe('hybridSearch', () => {
  it('hands the workspace to the ai function, and to the word search it falls back to', async () => {
    const meaning = vi.fn(() => Promise.reject(new ApiError('x', 500, '')));
    const words = vi.fn(() => Promise.resolve([hit('w')]));
    await hybridSearch('q', 8, { meaning, words }, 'matro');
    expect(meaning).toHaveBeenCalledWith('q', 8, 'matro', null);
    expect(words).toHaveBeenCalledWith('q', 8, 'matro', null);
  });

  it('hands the folder on with its workspace, to the word search too', async () => {
    const meaning = vi.fn(() => Promise.reject(new ApiError('x', 500, '')));
    const words = vi.fn(() => Promise.resolve([hit('w')]));
    await hybridSearch('q', 8, { meaning, words }, 'school', 'maths');
    expect(meaning).toHaveBeenCalledWith('q', 8, 'school', 'maths');
    expect(words).toHaveBeenCalledWith('q', 8, 'school', 'maths');
  });

  it('asks for every workspace by default', async () => {
    const meaning = vi.fn(() => Promise.resolve([hit('m')]));
    await hybridSearch('q', 8, { meaning, words: vi.fn() });
    expect(meaning).toHaveBeenCalledWith('q', 8, null, null);
  });

  it('uses the ai function when it answers and never runs the word search', async () => {
    const words = vi.fn(() => Promise.resolve([hit('w')]));
    const found = await hybridSearch('q', 8, { meaning: () => Promise.resolve([hit('m')]), words });
    expect(found.map((r) => r.id)).toEqual(['m']);
    expect(words).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing function', new ApiError('x', 404, '')],
    ['a refused query', new ApiError('x', 400, 'bad_request')],
    ['a server error', new ApiError('x', 500, 'server_error')],
    ['a network failure', new ApiError('x', 0, '')],
  ])('falls back to the word search on %s', async (_n, error) => {
    const words = vi.fn(() => Promise.resolve([hit('w')]));
    const found = await hybridSearch('q', 8, { meaning: () => Promise.reject(error), words });
    expect(found.map((r) => r.id)).toEqual(['w']);
    expect(words).toHaveBeenCalledWith('q', 8, null, null);
  });

  it('does not hide an authorisation refusal', async () => {
    const words = vi.fn();
    await expect(
      hybridSearch('q', 8, { meaning: () => Promise.reject(new ApiError('x', 403, '')), words }),
    ).rejects.toMatchObject({ status: 403 });
    expect(words).not.toHaveBeenCalled();
  });

  it('falls through to this device when the word search fails too', async () => {
    const down = new ApiError('x', 0, '');
    const found = await searchWithFallback({
      offline: false,
      server: () =>
        hybridSearch('q', 8, {
          meaning: () => Promise.reject(down),
          words: () => Promise.reject(down),
        }),
      local: () => Promise.resolve([hit('local')]),
    });
    expect(found).toEqual({ results: [hit('local')], offline: true, meaning: false });
  });
});
