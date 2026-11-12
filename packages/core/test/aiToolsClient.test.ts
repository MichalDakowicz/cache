import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskEvent, AskRequest } from '../src/ai/types';

type Call = [string, ...unknown[]];
let log: Call[];
let result: { data: unknown; error: unknown };
/** Overrides `result` for the pending table, so one test can fail that query alone. */
let pendingResult: { data: unknown; error: unknown } | null;
const queue: Response[] = [];
const bodies: Record<string, unknown>[] = [];

const builder = (table: string): unknown => {
  const proxy: unknown = new Proxy(() => undefined, {
    get(_t, method: string) {
      if (method === 'then')
        return (resolve: (v: unknown) => void) =>
          resolve(table === 'ai_tool_pending' && pendingResult ? pendingResult : result);
      return (...args: unknown[]) => {
        log.push([`${table}.${method}`, ...args]);
        return proxy;
      };
    },
  });
  return proxy;
};

vi.mock('../src/auth', () => ({
  getClient: () => ({
    from: builder,
    functions: {
      invoke(_name: string, options: { body: Record<string, unknown> }) {
        bodies.push(options.body);
        return Promise.resolve({ data: queue.shift(), error: null });
      },
    },
  }),
}));

const { createChat, dropPending, getChat, listChats, listPending, saveTurn } =
  await import('../src/ai/chats');
const { askStream, researchStream } = await import('../src/ai/ask');
const { listedSources, turnToClipboard, turnToMarkdown } = await import('../src/ai/format');

const chatRow = {
  id: 'c1',
  title: 'NAS',
  model: null,
  context_k: null,
  think: null,
  web: false,
  tools: ['s1', 's2'],
  created_at: 'c',
  updated_at: 'u',
};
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
const step = (over: Record<string, unknown> = {}) => ({
  server: 'homeserver',
  tool: 'disk_usage',
  args: { path: '/mnt/nas' },
  state: 'ok',
  summary: '1.9 TB of 8 TB used',
  n: 2,
  ...over,
});
const turnRow = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  position: 0,
  question: 'q',
  answer: 'a',
  sources: [],
  state: 'done',
  from_notes: false,
  model: null,
  mode: 'ask',
  research: null,
  tools: null,
  created_at: 't',
  ...over,
});

const sse = (...events: unknown[]): Response =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), {
    headers: { 'Content-Type': 'text/event-stream' },
  });

beforeEach(() => {
  log = [];
  result = { data: null, error: null };
  pendingResult = null;
  queue.length = 0;
  bodies.length = 0;
});

const sequence = (...items: unknown[]) => {
  const seq = [...items];
  result = {
    get data() {
      return seq.shift();
    },
    error: null,
  };
};

describe('tools in the database', () => {
  const read = async (turn: unknown) => {
    sequence(chatRow, [turn]);
    return getChat('c1');
  };

  it('reads the chat tool switches and the turn steps and sources', async () => {
    const pending = { ...step({ state: 'pending', pendingId: 'p1' }), n: undefined };
    delete (pending as { summary?: string }).summary;
    const chat = await read(
      turnRow({ sources: [toolSource()], tools: [step(), pending], state: 'waiting' }),
    );
    expect(chat?.tools).toEqual(['s1', 's2']);
    expect(chat?.turns[0]?.state).toBe('waiting');
    expect(chat?.turns[0]?.sources).toEqual([toolSource()]);
    expect(chat?.turns[0]?.tools).toEqual([
      step(),
      {
        server: 'homeserver',
        tool: 'disk_usage',
        args: { path: '/mnt/nas' },
        state: 'pending',
        pendingId: 'p1',
      },
    ]);
  });

  it('drops malformed tool steps and sources, keeps the rest in order', async () => {
    const chat = await read(
      turnRow({
        sources: [
          toolSource({ args: [1] }),
          toolSource({ n: '2' }),
          toolSource({ text: 3 }),
          toolSource({ n: 5 }),
        ],
        tools: [
          step({ state: 'running' }),
          step({ args: 'x' }),
          { server: 1, tool: 'x', args: {}, state: 'ok' },
          null,
          step({ state: 'denied', n: 'x', summary: 4 }),
        ],
      }),
    );
    expect(chat?.turns[0]?.sources).toEqual([toolSource({ n: 5 })]);
    expect(chat?.turns[0]?.tools).toEqual([
      { server: 'homeserver', tool: 'disk_usage', args: { path: '/mnt/nas' }, state: 'denied' },
    ]);
  });

  it('has no tools for a turn without them, or when they are not a list', async () => {
    expect((await read(turnRow()))?.turns[0]?.tools).toBeNull();
    expect((await read(turnRow({ tools: 'junk' })))?.turns[0]?.tools).toBeNull();
    sequence({ ...chatRow, tools: 'junk' }, []);
    expect((await getChat('c1'))?.tools).toEqual([]);
  });

  it('writes tools with the chat and the turn, and the waiting state', async () => {
    result = { data: chatRow, error: null };
    await createChat({ title: 'NAS', tools: ['s1'] });
    expect(log[0]?.[1]).toMatchObject({ tools: ['s1'] });
    log = [];
    result = { data: turnRow({ state: 'waiting' }), error: null };
    const saved = await saveTurn('c1', 0, {
      question: 'q',
      answer: '',
      sources: [],
      state: 'waiting',
      fromNotes: false,
      model: null,
      tools: [{ server: 's', tool: 't', args: {}, state: 'pending', pendingId: 'p' }],
    });
    expect(saved.state).toBe('waiting');
    expect(log[0]?.[1]).toMatchObject({
      state: 'waiting',
      tools: [{ server: 's', tool: 't', args: {}, state: 'pending', pendingId: 'p' }],
    });
  });

  it('flags the chats that wait for an OK, with one extra query', async () => {
    result = {
      data: [
        { id: 'c1', title: 'A', updated_at: 'u', ai_turns: [], chat_id: 'c1' },
        { id: 'c2', title: 'B', updated_at: 'v', ai_turns: [] },
      ],
      error: null,
    };
    const list = await listChats();
    expect(list.map((c) => c.waiting)).toEqual([true, false]);
    expect(log.filter((c) => c[0] === 'ai_tool_pending.select')).toEqual([
      ['ai_tool_pending.select', 'chat_id'],
    ]);
  });

  it('lists the chat summaries even when the pending query fails', async () => {
    result = {
      data: [{ id: 'c1', title: 'A', updated_at: 'u', ai_turns: [] }],
      error: null,
    };
    pendingResult = { data: null, error: { message: 'no', code: '42501' } };
    expect((await listChats())[0]).toMatchObject({ waiting: false });
  });

  it('reads and drops the pending calls of one chat', async () => {
    result = {
      data: [{ id: 'p1', position: 2, server: 's', tool: 't', arguments: { name: 'x' } }],
      error: null,
    };
    expect(await listPending('c1')).toEqual([
      { id: 'p1', position: 2, server: 's', tool: 't', args: { name: 'x' } },
    ]);
    expect(log).toEqual([
      ['ai_tool_pending.select', 'id, position, server, tool, arguments'],
      ['ai_tool_pending.eq', 'chat_id', 'c1'],
    ]);
    log = [];
    result = { data: null, error: null };
    await dropPending('c1');
    expect(log).toEqual([['ai_tool_pending.delete'], ['ai_tool_pending.eq', 'chat_id', 'c1']]);
  });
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
