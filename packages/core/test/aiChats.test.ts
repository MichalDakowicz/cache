import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = [string, ...unknown[]];
let log: Call[];
let result: { data: unknown; error: unknown };

const builder = (table: string): unknown => {
  const proxy: unknown = new Proxy(() => undefined, {
    get(_t, method: string) {
      if (method === 'then') return (resolve: (v: unknown) => void) => resolve(result);
      return (...args: unknown[]) => {
        log.push([`${table}.${method}`, ...args]);
        return proxy;
      };
    },
  });
  return proxy;
};

vi.mock('../src/auth', () => ({ getClient: () => ({ from: builder }) }));

const { createChat, deleteChat, getChat, listChats, renameChat, saveTurn, searchChats } =
  await import('../src/ai/chats');

const chatRow = {
  id: 'c1',
  title: 'Router',
  model: 'gemma4:e4b',
  context_k: 8,
  think: 'off',
  created_at: 'c',
  updated_at: 'u',
};

beforeEach(() => {
  log = [];
  result = { data: null, error: null };
});

describe('chat summaries', () => {
  it('lists newest first with the first answer line', async () => {
    result = {
      data: [
        {
          id: 'c1',
          title: 'Router',
          updated_at: 'u',
          ai_turns: [{ answer: '## Login [1]\nmore' }],
        },
        { id: 'c2', title: 'Empty', updated_at: 'v', ai_turns: [] },
      ],
      error: null,
    };
    expect(await listChats(10)).toEqual([
      { id: 'c1', title: 'Router', updatedAt: 'u', firstAnswerLine: 'Login', waiting: false },
      { id: 'c2', title: 'Empty', updatedAt: 'v', firstAnswerLine: '', waiting: false },
    ]);
    expect(log.map((c) => c[0])).toEqual([
      'ai_chats.select',
      'ai_chats.order',
      'ai_chats.order',
      'ai_chats.limit',
      'ai_chats.limit',
      'ai_tool_pending.select',
    ]);
    expect(log.filter((c) => c[0] === 'ai_chats.limit').at(-1)).toEqual(['ai_chats.limit', 10]);
  });

  it('searches titles with % _ and backslash taken literally', async () => {
    result = { data: [], error: null };
    await searchChats('50%_*a\\b', 3);
    expect(log.find((c) => c[0] === 'ai_chats.ilike')).toEqual([
      'ai_chats.ilike',
      'title',
      '%50\\%\\_\\*a\\\\b%',
    ]);
  });
});

describe('getChat', () => {
  it('returns the chat with turns mapped and ordered by position', async () => {
    const turn = {
      id: 't1',
      position: 0,
      question: 'q',
      answer: 'a',
      sources: null,
      state: 'done',
      from_notes: false,
      model: null,
      created_at: 't',
    };
    const seq = [chatRow, [turn]];
    result = {
      get data() {
        return seq.shift();
      },
      error: null,
    };
    const chat = await getChat('c1');
    expect(chat).toMatchObject({
      id: 'c1',
      contextK: 8,
      turns: [{ fromNotes: false, sources: [] }],
    });
    expect(log).toContainEqual(['ai_turns.order', 'position', { ascending: true }]);
  });

  it('is null when the chat is gone', async () => {
    expect(await getChat('nope')).toBeNull();
  });
});

describe('writes', () => {
  it('creates, renames and deletes', async () => {
    result = { data: chatRow, error: null };
    expect((await createChat({ title: 'Router', contextK: 8 })).title).toBe('Router');
    expect(log[0]).toEqual([
      'ai_chats.insert',
      { title: 'Router', model: null, context_k: 8, think: null, web: false, tools: [] },
    ]);
    await renameChat('c1', 'New');
    await deleteChat('c1');
    expect(log.map((c) => c[0])).toContain('ai_chats.update');
    expect(log.map((c) => c[0])).toContain('ai_chats.delete');
  });

  it('saves a turn as an upsert on (chat_id, position)', async () => {
    result = {
      data: {
        id: 't1',
        position: 1,
        question: 'q',
        answer: 'a',
        sources: [],
        state: 'stopped',
        from_notes: true,
        model: 'm',
        created_at: 't',
      },
      error: null,
    };
    const saved = await saveTurn('c1', 1, {
      question: 'q',
      answer: 'a',
      sources: [],
      state: 'stopped',
      fromNotes: true,
      model: 'm',
    });
    expect(saved.state).toBe('stopped');
    expect(log[0]).toEqual([
      'ai_turns.upsert',
      {
        chat_id: 'c1',
        position: 1,
        question: 'q',
        answer: 'a',
        sources: [],
        state: 'stopped',
        from_notes: true,
        model: 'm',
        mode: 'ask',
        research: null,
        tools: null,
        local: false,
      },
      { onConflict: 'chat_id,position' },
    ]);
  });

  it('throws an ApiError when the server refuses', async () => {
    result = { data: null, error: { message: 'denied', code: '42501' } };
    await expect(deleteChat('c1')).rejects.toMatchObject({ name: 'ApiError', code: '42501' });
  });
});
