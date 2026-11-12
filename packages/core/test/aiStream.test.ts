import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/request';

type Invoked = { data: unknown; error: unknown };
let next: Invoked | Error;
const queue: (Invoked | Error)[] = [];
const calls: { body: unknown; options: Record<string, unknown> }[] = [];

vi.mock('../src/auth', () => ({
  getClient: () => ({
    functions: {
      invoke(_name: string, options: { body: unknown }) {
        calls.push({ body: options.body, options });
        const now = queue.shift() ?? next;
        return now instanceof Error ? Promise.reject(now) : Promise.resolve(now);
      },
    },
  }),
}));

const { askStream, pullStream, aiModels } = await import('../src/ai/ask');

const sse = (...events: unknown[]): string =>
  events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');

function streamOf(chunks: (string | Error)[]): Response {
  const enc = new TextEncoder();
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const c = chunks[i++];
      if (c === undefined) controller.close();
      else if (c instanceof Error) controller.error(c);
      else controller.enqueue(enc.encode(c));
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

const stream = (...chunks: (string | Error)[]) => {
  next = { data: streamOf(chunks), error: null };
};
const collect = async <T>(it: AsyncIterable<T>): Promise<T[]> => {
  const out: T[] = [];
  for await (const e of it) out.push(e);
  return out;
};
const req = { mode: 'ask', q: 'hi' } as const;

beforeEach(() => {
  calls.length = 0;
  queue.length = 0;
});

describe('askStream', () => {
  it('sends the op with the request and only the signal', async () => {
    stream(sse({ t: 'done' }));
    const signal = new AbortController().signal;
    await collect(askStream({ ...req, model: 'm' }, signal));
    expect(calls[0]?.body).toEqual({ op: 'ask', mode: 'ask', q: 'hi', model: 'm' });
    expect(calls[0]?.options.signal).toBe(signal);
    expect(calls[0]?.options).not.toHaveProperty('timeout');
  });

  it('yields typed events, ignores unknown ones and stops after done', async () => {
    const events = [
      { t: 'searched', total: 2 },
      { t: 'future', x: 1 },
      { t: 'token', d: 'Hel' },
      { t: 'token', d: 'lo' },
      { t: 'done' },
      { t: 'token', d: 'never' },
    ];
    const text = `: ping\n\n${sse(...events)}data: {broken\n\n`;
    stream(text.slice(0, 30), text.slice(30));
    expect((await collect(askStream(req, new AbortController().signal))).map((e) => e.t)).toEqual([
      'searched',
      'token',
      'token',
      'done',
    ]);
  });

  it('yields a server error event and ends', async () => {
    stream(sse({ t: 'error', code: 'model_missing' }));
    expect(await collect(askStream(req, new AbortController().signal))).toEqual([
      { t: 'error', code: 'model_missing' },
    ]);
  });

  it('maps a 503 before the stream to ollama_unreachable', async () => {
    next = {
      data: null,
      error: { message: 'x', context: { status: 503, json: () => Promise.resolve({}) } },
    };
    await expect(collect(askStream(req, new AbortController().signal))).rejects.toMatchObject({
      status: 503,
      code: 'ollama_unreachable',
    });
  });

  it('maps a failed fetch to ApiError status 0', async () => {
    next = { data: null, error: { message: 'Failed to fetch', context: new TypeError('x') } };
    const err = await collect(askStream(req, new AbortController().signal)).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });

  it('maps an abort before the stream to AbortError', async () => {
    const abort = new DOMException('Aborted', 'AbortError');
    next = { data: null, error: { message: 'x', context: abort } };
    await expect(collect(askStream(req, new AbortController().signal))).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('maps an abort while reading to AbortError', async () => {
    const controller = new AbortController();
    stream(sse({ t: 'searched', total: 1 }), new DOMException('Aborted', 'AbortError'));
    const seen: string[] = [];
    const run = async () => {
      for await (const e of askStream(req, controller.signal)) seen.push(e.t);
    };
    await expect(run()).rejects.toMatchObject({ name: 'AbortError' });
    expect(seen).toEqual(['searched']);
  });

  it('maps a dropped connection to ApiError status 0 and an early end likewise', async () => {
    stream(sse({ t: 'searched', total: 1 }), new TypeError('network error'));
    await expect(collect(askStream(req, new AbortController().signal))).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    });
    stream(sse({ t: 'searched', total: 1 }));
    await expect(collect(askStream(req, new AbortController().signal))).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    });
  });

  it('rejects an answer that is not a stream', async () => {
    next = { data: { not: 'a response' }, error: null };
    await expect(collect(askStream(req, new AbortController().signal))).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});

describe('pullStream and aiModels', () => {
  it('streams pull progress', async () => {
    stream(sse({ t: 'progress', pct: 42 }, { t: 'done' }));
    expect(await collect(pullStream('llama3.2:3b', new AbortController().signal))).toEqual([
      { t: 'progress', pct: 42 },
      { t: 'done' },
    ]);
    expect(calls[0]?.body).toEqual({ op: 'pull', name: 'llama3.2:3b' });
  });

  it('resumes a pull after continue and never lets progress go down', async () => {
    const ok = (...events: unknown[]) => ({ data: streamOf([sse(...events)]), error: null });
    queue.push(
      ok({ t: 'progress', pct: 30 }, { t: 'continue' }),
      ok({ t: 'progress', pct: 10 }, { t: 'progress', pct: 55 }, { t: 'continue' }),
      ok({ t: 'progress', pct: 90 }, { t: 'done' }),
    );
    expect(await collect(pullStream('m', new AbortController().signal))).toEqual([
      { t: 'progress', pct: 30 },
      { t: 'progress', pct: 30 },
      { t: 'progress', pct: 55 },
      { t: 'progress', pct: 90 },
      { t: 'done' },
    ]);
    expect(calls).toHaveLength(3);
  });

  it('gives up with server_error after 20 continues that keep progressing', async () => {
    for (let i = 0; i < 25; i++) {
      queue.push({
        data: streamOf([sse({ t: 'progress', pct: i + 1 }, { t: 'continue' })]),
        error: null,
      });
    }
    const out = await collect(pullStream('m', new AbortController().signal));
    expect(out.at(-1)).toEqual({ t: 'error', code: 'server_error' });
    expect(calls).toHaveLength(20);
  });

  it('stops with timeout after 2 continues in a row without progress', async () => {
    queue.push(
      { data: streamOf([sse({ t: 'progress', pct: 40 }, { t: 'continue' })]), error: null },
      { data: streamOf([sse({ t: 'progress', pct: 40 }, { t: 'continue' })]), error: null },
      { data: streamOf([sse({ t: 'continue' })]), error: null },
      { data: streamOf([sse({ t: 'done' })]), error: null },
    );
    const out = await collect(pullStream('m', new AbortController().signal));
    expect(out.at(-1)).toEqual({ t: 'error', code: 'timeout' });
    expect(calls).toHaveLength(3);
  });

  it('stops with timeout after 60 minutes across calls', async () => {
    vi.useFakeTimers();
    try {
      const jump = {
        get data() {
          vi.setSystemTime(Date.now() + 61 * 60_000);
          return streamOf([sse({ t: 'progress', pct: 1 }, { t: 'continue' })]);
        },
        error: null,
      };
      queue.push(jump, {
        data: streamOf([sse({ t: 'progress', pct: 2 }, { t: 'continue' })]),
        error: null,
      });
      const out = await collect(pullStream('m', new AbortController().signal));
      expect(out.at(-1)).toEqual({ t: 'error', code: 'timeout' });
      expect(calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lists models', async () => {
    const answer = { reachable: true, models: [] };
    next = { data: answer, error: null };
    expect(await aiModels()).toBe(answer);
    expect(calls[0]?.body).toEqual({ op: 'models' });
  });
});
