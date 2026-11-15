import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, newDb, type FakeDb } from './aiOfflineFake';

let db: FakeDb;
vi.mock('../src/auth', () => ({ getClient: () => fakeClient(() => db) }));

const store = await import('../src/ai/offlineChats');
const { pushOfflineChats } = await import('../src/ai/offlinePush');
const { persistTurn } = await import('../src/ai/persist');
const { aiLocalEpoch, clearAiLocal } = await import('../src/ai/local');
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

const input = (question: string, answer = `a ${question}`, local = true) => ({
  question,
  answer,
  sources: [],
  state: 'done' as const,
  fromNotes: false,
  model: 'llama3.2:3b',
  ...(local && { local }),
});
const away = () => vi.fn().mockRejectedValue(new ApiError('offline', 0, ''));
const serverChat = (turns: { id: string; position: number; answer: string }[]) => {
  db.chats.push({ id: 'srv' });
  turns.forEach((t) => db.turns.push({ ...t, chat_id: 'srv', question: 'q' }));
  return {
    id: 'srv',
    title: 'T',
    model: null,
    contextK: null,
    think: null,
    web: false,
    tools: [],
    createdAt: '',
    updatedAt: '',
    turns: turns.map((t) => ({
      ...t,
      question: 'q',
      sources: [],
      state: 'done' as const,
      fromNotes: false,
      model: null,
      mode: 'ask' as const,
      research: null,
      tools: null,
      local: false,
      createdAt: '',
    })),
  };
};

describe('pushing offline chats', () => {
  it('drops a chat the server no longer has (23503)', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.failNext = { code: '23503', message: 'fk', status: 409 };
    await pushOfflineChats();
    expect(store.readPending()).toEqual([]);
  });

  it('keeps a chat the server refuses for good as it is and stops trying', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.failNext = { code: '42501', message: 'denied', status: 403 };
    await pushOfflineChats();
    expect(store.pendingChat(chat.id)).toMatchObject({ stuck: true, turns: [{ position: 0 }] });
    const before = db.requests;
    await pushOfflineChats();
    expect(db.requests).toBe(before);
    expect(db.turns).toEqual([]);
    expect(store.pendingChat(chat.id)?.turns).toHaveLength(1);
  });

  it('retries a chat after a passing failure', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.down = true;
    await pushOfflineChats();
    expect(store.pendingChat(chat.id)?.stuck).toBeUndefined();
    db.down = false;
    await pushOfflineChats();
    expect(store.readPending()).toEqual([]);
    expect(db.turns).toHaveLength(1);
  });

  it('does not bring back a chat deleted in Recent while it was being created', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.onUpsert = () => store.dropPending(chat.id);
    await pushOfflineChats();
    expect(db.chats).toEqual([]);
    expect(db.turns).toEqual([]);
  });

  it('sends nothing once this device was wiped while a push was on its way', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.onUpsert = () => clearAiLocal();
    await pushOfflineChats();
    expect(db.turns).toEqual([]);
    expect(data['cache-ai-offline']).toBeUndefined();
  });
});

describe('a chat with turns waiting here', () => {
  it('sends them first when the server answered a later turn, then saves that turn there', async () => {
    store.trackServerChat('srv');
    db.chats.push({ id: 'srv' });
    await persistTurn('srv', 0, input('mine'), away());
    const save = vi.fn(async (_c: string, position: number) => {
      // the waiting turn is on the server before the new one is
      expect(db.turns.map((t) => t.position)).toEqual([0]);
      return { id: 'new', position } as never;
    });
    await persistTurn('srv', 1, input('later', 'a later', false), save);
    expect(save).toHaveBeenCalledOnce();
    expect(store.readPending()).toEqual([]);
  });

  it('saves a later turn the server answered straight to a chat the server has, whatever waits', async () => {
    store.trackServerChat('srv');
    await persistTurn('srv', 0, input('mine'), away());
    db.down = true;
    const save = vi.fn().mockResolvedValue({ id: 'new', position: 1 });
    await persistTurn('srv', 1, input('later', 'a later', false), save);
    expect(save).toHaveBeenCalledOnce();
    expect(store.pendingChat('srv')?.turns.map((t) => t.position)).toEqual([0]);
  });

  it('holds a turn the server answered only while its chat is not on the server and cannot be sent', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    db.down = true;
    const save = away();
    const turn = await persistTurn(chat.id, 0, input('later', 'a later', false), save);
    expect(save).not.toHaveBeenCalled();
    expect(turn.position).toBe(0);
    expect(store.pendingChat(chat.id)?.turns).toHaveLength(1);
  });
});

describe('Try again', () => {
  it('offline on a turn the server has updates that turn when pushed, never adds a second', async () => {
    const chat = serverChat([{ id: 'S', position: 0, answer: 'old' }]);
    store.trackServerChat('srv');
    await persistTurn('srv', 0, input('q', 'new'), away(), { retryOf: 'S' });
    const merged = store.mergePending(chat, store.pendingChat('srv')!)!;
    expect(merged.turns.map((t) => [t.id, t.position, t.answer])).toEqual([['S', 0, 'new']]);
    await pushOfflineChats();
    expect(db.turns.map((t) => [t.id, t.answer])).toEqual([['S', 'new']]);
    expect(store.readPending()).toEqual([]);
  });

  it('finds a turn shown at a displaced position by its id, and replaces it there', async () => {
    store.trackServerChat('srv');
    const first = await persistTurn('srv', 1, input('mine', 'v1'), away());
    const chat = serverChat([
      { id: 'x0', position: 0, answer: 'a' },
      { id: 'x1', position: 1, answer: 'b' },
    ]);
    const shown = store.mergePending(chat, store.pendingChat('srv')!)!.turns.at(-1)!;
    expect([shown.id, shown.position]).toEqual([first.id, 2]);
    await persistTurn('srv', shown.position, input('mine', 'v2'), away(), { retryOf: shown.id });
    expect(store.pendingChat('srv')?.turns).toHaveLength(1);
    await pushOfflineChats();
    expect(db.turns.filter((t) => t.id === first.id)).toMatchObject([{ answer: 'v2' }]);
    expect(db.turns).toHaveLength(3);
  });

  it('keeps a newer version saved while the older one was being pushed', async () => {
    store.trackServerChat('srv');
    db.chats.push({ id: 'srv' });
    const first = await persistTurn('srv', 0, input('q', 'v1'), away());
    const push = pushOfflineChats();
    // Try again lands while the push waits for the server
    while (db.requests === 0) await Promise.resolve();
    await persistTurn('srv', 0, input('q', 'v2'), away(), { retryOf: first.id });
    await push;
    expect(store.pendingChat('srv')?.turns).toMatchObject([
      { id: first.id, turn: { answer: 'v2' } },
    ]);
    await pushOfflineChats();
    expect(db.turns).toMatchObject([{ id: first.id, answer: 'v2' }]);
    expect(store.readPending()).toEqual([]);
  });
});

describe('after a wipe', () => {
  it('does not write the answer back into the offline chats', async () => {
    const save = vi.fn(async () => {
      clearAiLocal();
      throw new ApiError('offline', 0, '');
    });
    await expect(persistTurn('srv', 0, input('secret question'), save)).rejects.toThrow();
    expect(data['cache-ai-offline']).toBeUndefined();
  });

  it('does not write a turn of a run that started before the wipe', async () => {
    const epoch = aiLocalEpoch();
    clearAiLocal();
    store.trackServerChat('srv');
    await expect(persistTurn('srv', 0, input('q'), away(), { epoch })).rejects.toThrow();
    expect(store.pendingChat('srv')?.turns).toEqual([]);
  });
});
