import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskEvent, AskRequest } from '../src/ai/types';

const queue: Response[] = [];
const bodies: Record<string, unknown>[] = [];

vi.mock('../src/auth', () => ({
  getClient: () => ({
    functions: {
      invoke(_name: string, options: { body: Record<string, unknown> }) {
        bodies.push(options.body);
        return Promise.resolve({ data: queue.shift(), error: null });
      },
    },
  }),
}));

const { askStream, researchStream } = await import('../src/ai/ask');
const { listedSources, turnToClipboard, turnToMarkdown } = await import('../src/ai/format');

const toolSource = (over: Record<string, unknown> = {}) => ({
  n: 2,
  kind: 'tool',
  server: 'homeserver',
  tool: 'disk_usage',
  args: { path: '/mnt/nas' },
  summary: '1.9 TB of 8 TB used',
  text: '1.9 TB used of 8 TB',
  ...over,
});
const sse = (...events: unknown[]): Response =>
  new Response(
    events
      .map(
        (e) => `data: ${JSON.stringify(e)}

`,
      )
      .join(''),
    {
      headers: { 'Content-Type': 'text/event-stream' },
    },
  );

beforeEach(() => {
  queue.length = 0;
  bodies.length = 0;
});

describe('tool events on the stream', () => {
  const approve = {
    t: 'approve',
    id: 'p1',
    server: 's',
    tool: 't',
    args: { a: 1 },
    readOnly: false,
  };

  it('ends an ask stream at approve, without an error', async () => {
    queue.push(sse({ t: 'tool', server: 's', tool: 't' }, approve));
    const got: unknown[] = [];
    for await (const e of askStream({ mode: 'ask', q: 'q' }, new AbortController().signal)) {
      got.push(e);
    }
    expect(got).toEqual([{ t: 'tool', server: 's', tool: 't' }, approve]);
  });

  it('passes the tool events of a research run through, and ends at approve', async () => {
    const found = { t: 'toolresult', source: toolSource() };
    const fail = { t: 'toolfail', server: 's', tool: 't', reason: 'failed' };
    const denied = { t: 'denied', server: 's', tool: 't' };
    queue.push(sse({ t: 'tool', server: 's', tool: 't' }, found, fail, denied, approve));
    const events: AskEvent[] = [];
    await researchStream(
      { mode: 'research', q: 'q', chat: 'c1', tools: [{ id: 's1' }] },
      (e) => events.push(e),
      new AbortController().signal,
    );
    expect(events.map((e) => e.t)).toEqual(['tool', 'toolresult', 'toolfail', 'denied', 'approve']);
    expect(bodies).toEqual([
      { op: 'ask', mode: 'research', q: 'q', chat: 'c1', tools: [{ id: 's1' }] },
    ]);
  });

  it('carries the position with the chat and the approval', async () => {
    queue.push(sse({ t: 'done' }));
    const body = {
      mode: 'ask',
      q: 'q',
      chat: 'c1',
      position: 4,
      approval: { id: 'p1', allow: false },
      tools: [],
    } satisfies AskRequest;
    for await (const e of askStream(body, new AbortController().signal)) expect(e.t).toBe('done');
    expect(bodies[0]).toMatchObject({ chat: 'c1', position: 4 });
  });

  it('sends a decision as a plain ask request', async () => {
    queue.push(sse({ t: 'done' }));
    const body = {
      mode: 'ask',
      q: 'q',
      chat: 'c1',
      approval: { id: 'p1', allow: true },
      tools: [],
    } satisfies AskRequest;
    for await (const e of askStream(body, new AbortController().signal)) {
      expect(e.t).toBe('done');
    }
    expect(bodies).toEqual([{ op: 'ask', ...body }]);
  });
});

describe('formats with tool sources', () => {
  const turn = {
    question: 'Q?',
    answer: 'Used it [1].',
    sources: [toolSource({ n: 1 })] as never,
  };

  it('lists a tool as server.tool in a saved note and in Copy', () => {
    const { body } = turnToMarkdown(turn, {
      title: true,
      answer: true,
      markers: true,
      sources: true,
    });
    expect(body).toContain('- [1] `homeserver.disk_usage`');
    expect(turnToClipboard(turn)).toContain('[1] homeserver.disk_usage');
  });

  it('research lists every tool result, even an uncited one', () => {
    const listed = listedSources({
      mode: 'research',
      answer: 'no marker',
      sources: [toolSource({ n: 1 })] as never,
    });
    expect(listed).toHaveLength(1);
  });
});
