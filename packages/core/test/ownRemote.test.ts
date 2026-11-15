import { describe, expect, it, vi } from 'vitest';

const ids = ['a', 'b', 'c', 'd', 'e'].map((x) => `0000-${x}`);
const cap = 2;
const calls: string[] = [];

/** A PostgREST that returns at most `cap` rows per response, whatever limit was asked for. */
const client = {
  from: () => ({
    select: () => {
      const query = (after: string | null) => ({
        eq: () => query(after),
        gt: (_c: string, last: string) => query(last),
        order: () => ({
          limit: async (n: number) => {
            calls.push(String(after));
            const rows = ids
              .filter((id) => after === null || id > after)
              .slice(0, Math.min(n, cap))
              .map((id) => ({ id, note_id: id, doc_id: null, chunk: 0, content_hash: 'h' }));
            return { data: rows, error: null };
          },
        }),
      });
      return query(null);
    },
  }),
};
vi.mock('../src/auth', () => ({ getClient: () => client }));

const { createSupabaseVectorRemote } = await import('../src/ai/own/remote');

describe('the server vector list', () => {
  it('reads on past a response the server cut below 1,000 rows', async () => {
    const all = await createSupabaseVectorRemote().list('embeddinggemma');
    expect(all.map((r) => r.id)).toEqual(ids);
    expect(calls).toHaveLength(4);
  });
});
