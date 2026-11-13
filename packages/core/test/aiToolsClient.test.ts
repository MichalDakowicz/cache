import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = [string, ...unknown[]];
let log: Call[];
let result: { data: unknown; error: unknown };

const builder = (): unknown => {
  const proxy: unknown = new Proxy(() => undefined, {
    get(_t, method: string) {
      if (method === 'then') return (resolve: (v: unknown) => void) => resolve(result);
      return (...args: unknown[]) => {
        log.push([`${method}`, ...args]);
        return proxy;
      };
    },
  });
  return proxy;
};

vi.mock('../src/auth', () => ({ getClient: () => ({ from: builder }) }));

const { createChat, getChat, saveTurn } = await import('../src/ai/chats');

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

beforeEach(() => {
  log = [];
  result = { data: null, error: null };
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

  it('keeps whether a pending step is read-only', async () => {
    const pending = step({ state: 'pending', pendingId: 'p1', readOnly: true });
    const chat = await read(
      turnRow({ state: 'waiting', tools: [pending, step({ readOnly: 'yes' })] }),
    );
    expect(chat?.turns[0]?.tools?.map((t) => t.readOnly)).toEqual([true, undefined]);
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
});
