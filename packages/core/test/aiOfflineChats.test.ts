import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, newDb, type FakeDb } from './aiOfflineFake';

let db: FakeDb;
vi.mock('../src/auth', () => ({ getClient: () => fakeClient(() => db) }));

const store = await import('../src/ai/offlineChats');
const { pushOfflineChats } = await import('../src/ai/offlinePush');
const { persistTurn } = await import('../src/ai/persist');
const { clearAiLocal } = await import('../src/ai/local');
const { ApiError } = await import('../src/request');

let data: Record<string, string>;
beforeEach(() => {
  data = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  db = newDb();
});

const input = (question: string, local = true) => ({
  question,
  answer: `a ${question}`,
  sources: [],
  state: 'done' as const,
  fromNotes: false,
  model: 'llama3.2:3b',
  ...(local && { local }),
});

describe('offline chats', () => {
  it('keeps a chat made offline with a client id, shows it in Recent and opens it without the server', async () => {
    const chat = store.startOfflineChat({ title: 'Router?' });
    await persistTurn(chat.id, 0, input('Router?'), vi.fn());
    const list = store.withPendingChats([], 5);
    expect(list).toMatchObject([{ id: chat.id, title: 'Router?', firstAnswerLine: 'a Router?' }]);
    const merged = store.mergePending(null, store.pendingChat(chat.id)!);
    expect(merged?.turns).toMatchObject([{ position: 0, local: true, question: 'Router?' }]);
  });

  it('pushes the chat and its turns once, however often it is called', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), vi.fn());
    await persistTurn(chat.id, 1, input('two'), vi.fn());
    expect(await pushOfflineChats()).toBe(1);
    expect(await pushOfflineChats()).toBe(0);
    expect(db.chats.map((c) => c.id)).toEqual([chat.id]);
    expect(db.turns.map((t) => [t.position, t.local])).toEqual([
      [0, true],
      [1, true],
    ]);
    expect(store.readPending()).toEqual([]);
  });

  it('does not duplicate a turn whose push landed but was not forgotten', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    const turn = await persistTurn(chat.id, 0, input('one'), vi.fn());
    db.chats.push({ id: chat.id });
    db.turns.push({ id: turn.id, chat_id: chat.id, position: 0 });
    await pushOfflineChats();
    expect(db.turns).toHaveLength(1);
    expect(store.readPending()).toEqual([]);
  });

  it('appends a follow-up to a chat on the server at the next free position', async () => {
    const save = vi.fn().mockRejectedValue(new ApiError('offline', 0, ''));
    db.chats.push({ id: 'srv' });
    // another device wrote positions 0 and 1 meanwhile; this one asked for 1
    db.turns.push(
      { id: 'x0', chat_id: 'srv', position: 0 },
      { id: 'x1', chat_id: 'srv', position: 1 },
    );
    await persistTurn('srv', 1, input('late'), save);
    expect(store.pendingChat('srv')?.onServer).toBe(true);
    await pushOfflineChats();
    expect(db.turns.find((t) => t.question === 'late')?.position).toBe(2);
    expect(db.chats).toHaveLength(1);
  });

  it('takes the next free position when the insert itself clashes', async () => {
    db.chats.push({ id: 'srv' });
    store.trackServerChat('srv');
    await persistTurn('srv', 0, input('mine'), vi.fn());
    db.failNext = { code: '23505', message: 'dup' };
    db.turns.push({ id: 'x0', chat_id: 'srv', position: 0 });
    await pushOfflineChats();
    expect(db.turns.map((t) => t.position).sort()).toEqual([0, 1]);
  });

  it('leaves a turn the server refused for the next try', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), vi.fn());
    db.failNext = { code: '', message: 'network', status: 503 };
    await pushOfflineChats();
    expect(store.pendingChat(chat.id)?.turns).toHaveLength(1);
    await pushOfflineChats();
    expect(store.readPending()).toEqual([]);
  });

  it('saves on the server when it can, and a turn not answered here is never held back for it', async () => {
    const save = vi.fn().mockResolvedValue({ id: 't' });
    await persistTurn('srv', 0, input('x'), save);
    expect(store.readPending()).toEqual([]);
    save.mockRejectedValue(new ApiError('offline', 0, ''));
    await expect(persistTurn('srv', 1, input('y', false), save)).rejects.toBeInstanceOf(ApiError);
    expect(store.readPending()).toEqual([]);
  });

  it('is wiped with the local copy', async () => {
    store.startOfflineChat({ title: 'Q' });
    clearAiLocal();
    expect(store.readPending()).toEqual([]);
  });

  it('shows pending turns after the server ones at free positions', () => {
    store.trackServerChat('srv');
    const pending = {
      ...store.pendingChat('srv')!,
      turns: [{ id: 'p', position: 0, createdAt: 'c', turn: input('mine') }],
    };
    const server = {
      id: 'srv',
      title: 'T',
      model: null,
      contextK: null,
      think: null,
      web: false,
      tools: [],
      createdAt: '',
      updatedAt: '',
      turns: [
        {
          id: 's0',
          position: 0,
          question: 'q',
          answer: 'a',
          sources: [],
          state: 'done' as const,
          fromNotes: true,
          model: null,
          mode: 'ask' as const,
          research: null,
          tools: null,
          local: false,
          createdAt: '',
        },
      ],
    };
    expect(store.mergePending(server, pending)?.turns.map((t) => t.position)).toEqual([0, 1]);
  });
});
