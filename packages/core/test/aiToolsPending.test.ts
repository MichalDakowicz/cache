import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = [string, ...unknown[]];
let log: Call[];
let result: { data: unknown; error: unknown };
/** Overrides `result` for the pending table, so one test can fail that query alone. */
let pendingResult: { data: unknown; error: unknown } | null;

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

vi.mock('../src/auth', () => ({ getClient: () => ({ from: builder }) }));

const { listChats } = await import('../src/ai/chats');
const { dropPendingTurn, listPending } = await import('../src/ai/chatTools');

beforeEach(() => {
  log = [];
  result = { data: null, error: null };
  pendingResult = null;
});

describe('pending tool calls in the database', () => {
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

  it('reads the pending calls of one chat', async () => {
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
  });

  it('drops the call of one turn only, and says whether a row was deleted', async () => {
    result = { data: [{ id: 'p1' }], error: null };
    expect(await dropPendingTurn('c1', 2)).toBe(true);
    expect(log).toEqual([
      ['ai_tool_pending.delete'],
      ['ai_tool_pending.eq', 'chat_id', 'c1'],
      ['ai_tool_pending.eq', 'position', 2],
      ['ai_tool_pending.select', 'id'],
    ]);
    result = { data: [], error: null };
    expect(await dropPendingTurn('c1', 2)).toBe(false);
    result = { data: null, error: { message: 'no', code: '42501' } };
    await expect(dropPendingTurn('c1', 2)).rejects.toThrow();
  });
});
