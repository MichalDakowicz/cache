import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OwnFailed,
  OwnUnreachable,
  ownChatStream,
  ownEmbed,
  ownPull,
  ownShow,
  ownTags,
} from '../src/ai/own/client';
import { queryInput } from '../src/ai/own/embedQuery';
import { queryText } from '../../../supabase/functions/ai/chunk';

const URL = 'http://localhost:11434';

const stream = (lines: string[]): Response =>
  new Response(
    new ReadableStream({
      start(c) {
        const enc = new TextEncoder();
        for (const l of lines) c.enqueue(enc.encode(l));
        c.close();
      },
    }),
    { status: 200 },
  );

function fetchOnce(res: Response | Error) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => {
    if (res instanceof Error) throw res;
    return res;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('own Ollama client', () => {
  it('lists models with canonical names', async () => {
    const fn = fetchOnce(
      Response.json({
        models: [{ name: 'embeddinggemma:latest', size: 5 }, { name: 'qwen3:8b' }, {}],
      }),
    );
    expect(await ownTags(URL)).toEqual([
      { name: 'embeddinggemma', sizeBytes: 5 },
      { name: 'qwen3:8b', sizeBytes: 0 },
    ]);
    expect(fn.mock.calls[0]![0]).toBe(`${URL}/api/tags`);
  });

  it('tells a chat model from an embedding model by capability', async () => {
    fetchOnce(
      Response.json({
        capabilities: ['completion', 'thinking', 'tools'],
        model_info: { 'general.architecture': 'qwen3', 'qwen3.context_length': 40960 },
      }),
    );
    expect(await ownShow(URL, 'qwen3:8b')).toMatchObject({
      chat: true,
      thinking: true,
      tools: true,
      contextLength: 40960,
    });
    fetchOnce(
      Response.json({
        capabilities: ['embedding'],
        model_info: { 'general.architecture': 'gemma3', 'gemma3.embedding_length': 768 },
      }),
    );
    expect(await ownShow(URL, 'embeddinggemma')).toMatchObject({
      chat: false,
    });
  });

  it('embeds with the search model kept warm and truncation on', async () => {
    const fn = fetchOnce(
      Response.json({
        embeddings: [
          [1, 2],
          [3, 4],
        ],
      }),
    );
    expect(await ownEmbed(URL, 'embeddinggemma', ['a', 'b'])).toEqual([
      [1, 2],
      [3, 4],
    ]);
    const body = JSON.parse(String(fn.mock.calls[0]![1]?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ model: 'embeddinggemma', input: ['a', 'b'], truncate: true });
    expect(body.keep_alive).toBeTruthy();
  });

  it('returns null for an answer that is not one vector per input', async () => {
    fetchOnce(Response.json({ embeddings: [[1]] }));
    expect(await ownEmbed(URL, 'm', ['a', 'b'])).toBeNull();
    fetchOnce(Response.json({ nope: true }));
    expect(await ownEmbed(URL, 'm', ['a'])).toBeNull();
  });

  it('says not reachable for a network or CORS failure, failed for an error status', async () => {
    fetchOnce(new TypeError('Failed to fetch'));
    await expect(ownTags(URL)).rejects.toBeInstanceOf(OwnUnreachable);
    fetchOnce(new Response('boom', { status: 500 }));
    await expect(ownTags(URL)).rejects.toMatchObject({ status: 500 });
    fetchOnce(new Response('not json', { status: 200 }));
    await expect(ownTags(URL)).rejects.toBeInstanceOf(OwnFailed);
  });

  it('never follows a redirect, so no text can leave this computer through one', async () => {
    const seen: (RequestInit | undefined)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, init?: RequestInit) => {
        seen.push(init);
        return Response.json({
          models: [],
          embeddings: [[1]],
          capabilities: [],
          status: 'success',
        });
      }),
    );
    await ownTags(URL);
    await ownShow(URL, 'm');
    await ownEmbed(URL, 'm', ['a']);
    await ownChatStream(URL, { model: 'm', messages: [] }, { onLine: () => undefined });
    await ownPull(URL, 'm', { onProgress: () => undefined }).catch(() => undefined);
    expect(seen).toHaveLength(5);
    expect(seen.map((i) => i?.redirect)).toEqual(Array(5).fill('error'));
    // a redirect the browser refuses surfaces as a failed fetch
    fetchOnce(new TypeError('redirect mode is set to error'));
    await expect(ownEmbed(URL, 'm', ['a'])).rejects.toBeInstanceOf(OwnUnreachable);
  });

  it("rethrows the caller's own abort instead of calling it unreachable", async () => {
    const ctl = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, init?: RequestInit) => {
        ctl.abort();
        init?.signal?.throwIfAborted();
        return Response.json({});
      }),
    );
    await expect(ownTags(URL, ctl.signal)).rejects.not.toBeInstanceOf(OwnUnreachable);
  });

  it('streams chat lines that arrive split across chunks', async () => {
    fetchOnce(
      stream([
        '{"message":{"content":"Hel"}}\n{"mess',
        'age":{"content":"lo"}}\n',
        'not json\n{"done":true}',
      ]),
    );
    const got: Record<string, unknown>[] = [];
    await ownChatStream(URL, { model: 'm', messages: [] }, { onLine: (l) => got.push(l) });
    expect(got).toEqual([
      { message: { content: 'Hel' } },
      { message: { content: 'lo' } },
      { done: true },
    ]);
  });

  it('reports pull progress and fails without a success line', async () => {
    fetchOnce(
      stream([
        '{"status":"pulling","total":200,"completed":50}\n',
        '{"status":"pulling","total":200,"completed":200}\n{"status":"success"}\n',
      ]),
    );
    const seen: number[] = [];
    await ownPull(URL, 'm', { onProgress: (p) => seen.push(p) });
    expect(seen).toEqual([25, 100]);

    fetchOnce(stream(['{"error":"no such model"}\n']));
    await expect(ownPull(URL, 'm', { onProgress: () => undefined })).rejects.toBeInstanceOf(
      OwnFailed,
    );
  });
});

describe('the query text', () => {
  it('is the one the server gives embeddinggemma', () => {
    expect(queryInput('disk models')).toBe(queryText('disk models'));
    expect(queryInput('half \uD83D')).toBe(queryText('half \uD83D'));
  });
});
