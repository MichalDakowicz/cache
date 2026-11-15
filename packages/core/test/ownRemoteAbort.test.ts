import { describe, expect, it, vi } from 'vitest';

const seen: AbortSignal[] = [];

/** A query that records the signal it was given and answers with nothing. */
const query = (): Record<string, unknown> => {
  const q: Record<string, unknown> = {
    eq: () => q,
    gt: () => q,
    in: () => q,
    order: () => q,
    limit: () => q,
    abortSignal: (s: AbortSignal) => {
      seen.push(s);
      return Promise.resolve({ data: [], error: null });
    },
  };
  return q;
};
vi.mock('../src/auth', () => ({ getClient: () => ({ from: () => ({ select: query }) }) }));

const { createSupabaseVectorRemote } = await import('../src/ai/own/remote');

describe('the server vector reads and an abort', () => {
  it('pass the signal to the listing and to a download', async () => {
    const ctl = new AbortController();
    const remote = createSupabaseVectorRemote();
    await remote.list('embeddinggemma', ctl.signal);
    await remote.fetch('notes', ['a'], 'embeddinggemma', ctl.signal);
    expect(seen).toEqual([ctl.signal, ctl.signal]);
  });
});
