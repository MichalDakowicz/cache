import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskEvent } from '../src/ai/types';

const queue: Response[] = [];
const calls: { body: Record<string, unknown> }[] = [];

vi.mock('../src/auth', () => ({
  getClient: () => ({
    functions: {
      invoke(_name: string, options: { body: Record<string, unknown> }) {
        calls.push({ body: options.body });
        return Promise.resolve({ data: queue.shift(), error: null });
      },
    },
  }),
}));

const { researchStream } = await import('../src/ai/ask');

const sse = (...events: unknown[]): Response =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), {
    headers: { 'Content-Type': 'text/event-stream' },
  });
const token = (d: string) => ({ t: 'token', d });
const resume = {
  model: 'fake-chat',
  contextK: 8,
  think: 'off',
  sources: [{ n: 1, kind: 'note', title: 'T', host: '', text: 'text' }],
  history: [],
  context: null,
};
const run = async (req: Parameters<typeof researchStream>[0] = { mode: 'research', q: 'q' }) => {
  const events: AskEvent[] = [];
  await researchStream(req, (e) => events.push(e), new AbortController().signal);
  return events;
};

beforeEach(() => {
  queue.length = 0;
  calls.length = 0;
  vi.useRealTimers();
});

describe('researchStream', () => {
  it('passes one window through unchanged', async () => {
    queue.push(sse({ t: 'searched', total: 1 }, token('## Hi'), { t: 'done' }));
    const events = await run({ mode: 'research', q: 'q', web: true });
    expect(events.map((e) => e.t)).toEqual(['searched', 'token', 'done']);
    expect(calls[0]!.body).toEqual({ op: 'ask', mode: 'research', q: 'q', web: true });
  });

  it('keeps the workspace on the follow-up requests', async () => {
    queue.push(sse(token('a'), { t: 'continue', resume }), sse(token('b'), { t: 'done' }));
    await run({ mode: 'research', q: 'q', workspace: 'w1' });
    expect(calls.map((c) => c.body.workspace)).toEqual(['w1', 'w1']);
    expect(calls[1]!.body).toMatchObject({ resume, partial: 'a' });
  });

  it('asks again with the resume and the answer so far, and shows one run', async () => {
    queue.push(
      sse(
        { t: 'searched', total: 1 },
        { t: 'writing', model: 'fake-chat' },
        token('## Sh'),
        token('ort'),
        {
          t: 'continue',
          resume,
        },
      ),
      sse({ t: 'writing', model: 'again' }, { t: 'think', d: 'hm' }, token(' answer'), {
        t: 'continue',
        resume,
      }),
      sse(token('.'), { t: 'done' }),
    );
    const events = await run();
    expect(calls).toHaveLength(3);
    expect(calls[1]!.body).toMatchObject({ mode: 'research', resume, partial: '## Short' });
    expect(calls[2]!.body).toMatchObject({ resume, partial: '## Short answer' });
    expect(events.map((e) => e.t)).toEqual([
      'searched',
      'writing',
      'token',
      'token',
      'think',
      'token',
      'token',
      'done',
    ]);
    expect(events.filter((e) => e.t === 'writing')).toHaveLength(1);
  });

  it('sends only the resume and the partial on a continuation, however long the history', async () => {
    queue.push(sse(token('a'), { t: 'continue', resume }), sse(token('b'), { t: 'done' }));
    const history = Array.from({ length: 6 }, () => ({ q: 'q'.repeat(4000), a: 'a'.repeat(8000) }));
    await run({ mode: 'research', q: 'q', history, about: { text: 'x'.repeat(16000) }, web: true });
    expect(Object.keys(calls[1]!.body).sort()).toEqual(['mode', 'op', 'partial', 'q', 'resume']);
    expect(JSON.stringify(calls[1]!.body).length).toBeLessThan(2000);
    expect(calls[0]!.body).toHaveProperty('history');
  });

  it('stops after two windows in a row without a new token', async () => {
    queue.push(
      sse(token('a'), { t: 'continue', resume }),
      sse({ t: 'think', d: 'x' }, { t: 'continue', resume }),
      sse({ t: 'continue', resume }),
      sse(token('never'), { t: 'done' }),
    );
    const events = await run();
    expect(calls).toHaveLength(3);
    expect(events.at(-1)).toEqual({ t: 'error', code: 'timeout' });
  });

  it('stops after about ten minutes in all', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    queue.push(
      sse(token('a'), { t: 'continue', resume }),
      sse(token('b'), { t: 'continue', resume }),
    );
    const events: AskEvent[] = [];
    const done = researchStream(
      { mode: 'research', q: 'q' },
      (e) => {
        events.push(e);
        if (e.t === 'token' && e.d === 'a') vi.setSystemTime(Date.now() + 11 * 60_000);
      },
      new AbortController().signal,
    );
    await done;
    expect(calls).toHaveLength(1);
    expect(events.at(-1)).toEqual({ t: 'error', code: 'timeout' });
  });

  it('refuses to send back an answer longer than the server takes', async () => {
    queue.push(sse(token('x'.repeat(32_001)), { t: 'continue', resume }));
    const events = await run();
    expect(calls).toHaveLength(1);
    expect(events.at(-1)).toEqual({ t: 'error', code: 'timeout' });
  });

  it('refuses to send back an answer that is too big once JSON-escaped', async () => {
    // 17000 control characters are under 32000 characters but six bytes each as JSON
    queue.push(sse(token(''.repeat(17_000)), { t: 'continue', resume }));
    const events = await run();
    expect(calls).toHaveLength(1);
    expect(events.at(-1)).toEqual({ t: 'error', code: 'timeout' });
  });

  it('passes an error through and does not continue', async () => {
    queue.push(sse(token('a'), { t: 'error', code: 'model_missing' }));
    const events = await run();
    expect(events.at(-1)).toEqual({ t: 'error', code: 'model_missing' });
    expect(calls).toHaveLength(1);
  });

  it('knows the research steps and drops events it does not know', async () => {
    queue.push(
      sse(
        { t: 'query', q: 'one' },
        { t: 'searchfail' },
        { t: 'weboff' },
        { t: 'reading', total: 2, hosts: ['example.test'] },
        { t: 'web', items: [], tried: 2 },
        { t: 'future' },
        { t: 'done' },
      ),
    );
    expect((await run()).map((e) => e.t)).toEqual([
      'query',
      'searchfail',
      'weboff',
      'reading',
      'web',
      'done',
    ]);
  });
});
