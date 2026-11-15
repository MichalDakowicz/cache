import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sourceHash } from '../src/ai/own/chunks';
import { setOwnCopyProvider } from '../src/ai/own/copy';
import { forgetVectors } from '../src/ai/own/cache';
import { ASK_EMBED_MS, QUERY_EMBED_MS, embedQuery, queryInput } from '../src/ai/own/embedQuery';
import { localPieces } from '../src/ai/own/pieces';
import { writeOwnOllama } from '../src/ai/own/settings';
import { OWN_EMBED_DIMS } from '../src/ai/own/vectors';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { ViewRow } from '../src/sync/types';

const vector = (n: number): number[] => Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0));

let inputs: string[];
let answer: () => Promise<Response>;

beforeEach(() => {
  const data: Record<string, string> = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  inputs = [];
  answer = async () => Response.json({ embeddings: [vector(OWN_EMBED_DIMS)] });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      inputs.push((JSON.parse(String(init.body)) as { input: string[] }).input[0]!);
      return answer();
    }),
  );
  writeOwnOllama({ on: true, searchModel: 'embeddinggemma' });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setOwnCopyProvider(async () => null);
});

describe('embedQuery', () => {
  it('sends a question to Ask exactly as the server does: first 1,000 characters, prefix only', async () => {
    const question = `Disk -Old WITH Caps ${'x'.repeat(1200)}`;
    await embedQuery(question, ASK_EMBED_MS, undefined, 'ask');
    expect(inputs).toEqual([queryInput(question.slice(0, 1000))]);
  });

  it("keeps Ctrl K's own cleaned-up query for the palette", async () => {
    await embedQuery('Disk Models', QUERY_EMBED_MS);
    expect(inputs).toEqual([queryInput('disk models')]);
    await embedQuery('disks -old', QUERY_EMBED_MS);
    expect(inputs).toHaveLength(1);
  });

  it('refuses a vector that is not as wide as the search model makes them', async () => {
    answer = async () => Response.json({ embeddings: [vector(OWN_EMBED_DIMS - 1)] });
    expect(await embedQuery('disks', ASK_EMBED_MS, undefined, 'ask')).toBeNull();
    answer = async () => Response.json({ embeddings: [vector(OWN_EMBED_DIMS)] });
    expect(await embedQuery('disks', ASK_EMBED_MS, undefined, 'ask')).toHaveLength(OWN_EMBED_DIMS);
  });

  it("gives Ask the server's 3 s, not Ctrl K's 0.8 s", () => {
    expect(ASK_EMBED_MS).toBe(3000);
    expect(QUERY_EMBED_MS).toBe(800);
  });
});

describe('localPieces waits for the question vector as the server does', () => {
  it('still gets a vector that takes 1 s', async () => {
    const store = createMemoryStore();
    const row = {
      id: 'a',
      title: 'Disks',
      body: 'storage box',
      updated_at: '',
      trashed_at: null,
      ai_excluded: false,
    } as unknown as ViewRow;
    const hash = await sourceHash('notes:a', 'Disks', 'storage box');
    await store.writePieces(
      'notes',
      'a',
      { table: 'notes', id: 'a', hash, model: 'embeddinggemma', pieces: 1 },
      [
        {
          table: 'notes',
          id: 'a',
          chunk: 0,
          heading: '',
          content: 'storage box',
          vector: Float32Array.from(vector(OWN_EMBED_DIMS)),
        },
      ],
    );
    setOwnCopyProvider(async () => ({ store, rows: async (t) => (t === 'notes' ? [row] : []) }));
    forgetVectors();
    answer = () =>
      new Promise((resolve) =>
        setTimeout(() => resolve(Response.json({ embeddings: [vector(OWN_EMBED_DIMS)] })), 1000),
      );
    expect((await localPieces('storage', { limit: 4 }))[0]?.distance).not.toBeNull();
  });
});
