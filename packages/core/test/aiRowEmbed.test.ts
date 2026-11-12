import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyEmbedFailure } from '../../../supabase/functions/ai/budget';
import { EMBED_BATCH, embedBatches } from '../../../supabase/functions/ai/embed';
import { parseEmbeddings } from '../../../supabase/functions/ai/lib';
import { embedOne, vectorsFor, type RowDeps } from '../../../supabase/functions/ai/rowEmbed';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const vec = (n: number) => Array.from({ length: 768 }, () => n);

function vdeps(expired = () => false) {
  return {
    embed: (t: string[]) => embedBatches('http://ollama', 'm', t, Date.now() + 30_000),
    parse: parseEmbeddings,
    expired,
    classify: classifyEmbedFailure,
    batch: EMBED_BATCH,
  };
}

const answer = (status: number) => vi.fn(async () => new Response('{}', { status }));

describe('vectorsFor classification', () => {
  it('returns vectors on a good answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ embeddings: [vec(1)] })),
    );
    expect(await vectorsFor(['a'], vdeps())).toEqual({ vectors: [vec(1)] });
  });

  it('counts a 2xx with an unusable payload as a row failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ embeddings: [[1, 2]] })),
    );
    expect(await vectorsFor(['a'], vdeps())).toBe('row');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not json', { status: 200 })),
    );
    expect(await vectorsFor(['a'], vdeps())).toBe('row');
  });

  it('counts an input-specific 4xx as a row failure', async () => {
    for (const status of [400, 413, 422]) {
      vi.stubGlobal('fetch', answer(status));
      expect(await vectorsFor(['a'], vdeps()), String(status)).toBe('row');
    }
  });

  it('treats 5xx, 429, 503, 404 and a refused connection as Ollama down', async () => {
    for (const status of [500, 429, 503, 404]) {
      vi.stubGlobal('fetch', answer(status));
      expect(await vectorsFor(['a'], vdeps()), String(status)).toBe('down');
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('refused'))),
    );
    expect(await vectorsFor(['a'], vdeps())).toBe('down');
  });

  it('treats a timeout as Ollama down', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_u: string, init: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) =>
            init.signal.addEventListener('abort', () => reject(new Error('abort'))),
          ),
      ),
    );
    const p = vectorsFor(['a'], {
      ...vdeps(),
      embed: (t) => embedBatches('http://ollama', 'm', t, Date.now() + 1_000),
    });
    await vi.advanceTimersByTimeAsync(1_100);
    expect(await p).toBe('down');
  });

  it('abandons when the deadline passed, even if the failure looks like Ollama', async () => {
    vi.stubGlobal('fetch', answer(503));
    expect(
      await vectorsFor(
        ['a'],
        vdeps(() => true),
      ),
    ).toBe('abandon');
    expect(await vectorsFor(['a'], { ...vdeps(), embed: async () => null })).toBe('abandon');
  });
});

function rowDeps(over: Partial<RowDeps> = {}) {
  const calls: string[] = [];
  const deps: RowDeps = {
    rpc: async (fn) => {
      calls.push(fn);
      return { data: true, error: null };
    },
    source: async () => ({ title: 't', body: 'b', hash: 'h', fresh: false }),
    model: 'm',
    pieces: () => [{ heading: '', content: 'x' }],
    text: (_t, p) => p.content,
    literal: () => '[0]',
    vectors: async () => ({ vectors: [[0]] }),
    fullBudget: false,
    ...over,
  };
  return { deps, calls };
}

describe('embedOne', () => {
  it('writes the pieces on success', async () => {
    const { deps, calls } = rowDeps();
    expect(await embedOne('note', 'id', deps)).toEqual({ chunks: 1, skipped: false });
    expect(calls).toEqual(['ai_replace_chunks']);
  });

  it('counts a row failure', async () => {
    const { deps, calls } = rowDeps({ vectors: async () => 'row' });
    expect(await embedOne('note', 'id', deps)).toBe('failed');
    expect(calls).toEqual(['ai_mark_failed']);
  });

  it('counts nothing when Ollama is down', async () => {
    const { deps, calls } = rowDeps({ vectors: async () => 'down' });
    expect(await embedOne('note', 'id', deps)).toBe('down');
    expect(calls).toEqual([]);
  });

  it('abandons a late row without a failure', async () => {
    const { deps, calls } = rowDeps({ vectors: async () => 'abandon' });
    expect(await embedOne('note', 'id', deps)).toBeNull();
    expect(calls).toEqual([]);
  });

  it('counts a failure when the row that had the whole budget is abandoned', async () => {
    const { deps, calls } = rowDeps({ vectors: async () => 'abandon', fullBudget: true });
    expect(await embedOne('doc', 'id', deps)).toBeNull();
    expect(calls).toEqual(['ai_mark_failed']);
  });

  it('skips a fresh or missing row', async () => {
    const fresh = rowDeps({
      source: async () => ({ title: '', body: '', hash: 'h', fresh: true }),
    });
    expect(await embedOne('note', 'id', fresh.deps)).toEqual({ chunks: 0, skipped: true });
    const gone = rowDeps({ source: async () => undefined });
    expect(await embedOne('note', 'id', gone.deps)).toEqual({ chunks: 0, skipped: true });
  });

  it('never calls Ollama for a row kept out of AI, which the source query no longer returns', async () => {
    const vectors = vi.fn(async () => ({ vectors: [[0]] }));
    const { deps, calls } = rowDeps({ source: async () => undefined, vectors });
    expect(await embedOne('doc', 'id', deps)).toEqual({ chunks: 0, skipped: true });
    expect(vectors).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('counts a failure when the write itself fails', async () => {
    const calls: string[] = [];
    const { deps } = rowDeps({
      rpc: async (fn) => {
        calls.push(fn);
        return { data: null, error: fn === 'ai_replace_chunks' ? { code: 'x' } : null };
      },
    });
    expect(await embedOne('note', 'id', deps)).toBe('failed');
    expect(calls).toEqual(['ai_replace_chunks', 'ai_mark_failed']);
  });
});
