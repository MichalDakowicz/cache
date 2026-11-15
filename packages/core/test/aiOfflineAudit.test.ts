import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, newDb, type FakeDb } from './aiOfflineFake';

let db: FakeDb;
vi.mock('../src/auth', () => ({ getClient: () => fakeClient(() => db) }));

const store = await import('../src/ai/offlineChats');
const { pushOfflineChats, isDataError } = await import('../src/ai/offlinePush');
const { persistTurn } = await import('../src/ai/persist');
const { aiLocalEpoch, clearAiLocal, keepQuestion, listKept } = await import('../src/ai/local');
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
const away = () => vi.fn().mockRejectedValue(new ApiError('offline', 0, ''));

describe('which refusals are for good', () => {
  it('counts only data errors, never a bare HTTP status or a lost connection', () => {
    const err = (code: string, status: number) => new ApiError('x', status, code);
    expect(isDataError(err('', 403))).toBe(false);
    expect(isDataError(err('', 404))).toBe(false);
    expect(isDataError(err('', 502))).toBe(false);
    expect(isDataError(err('', 0))).toBe(false);
    expect(isDataError(err('PGRST301', 401))).toBe(false);
    expect(isDataError(err('22P02', 400))).toBe(true);
    expect(isDataError(err('23514', 400))).toBe(true);
    expect(isDataError(err('23503', 409))).toBe(false);
    expect(isDataError(err('23505', 409))).toBe(false);
    expect(isDataError(err('42501', 403))).toBe(true);
    expect(isDataError(err('PGRST204', 400))).toBe(true);
  });

  it('does not stick a chat on a proxy 403 while the server is down', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.failNext = { code: '', message: 'proxy', status: 403 };
    await pushOfflineChats();
    expect(store.pendingChat(chat.id)?.stuck).toBeUndefined();
    await pushOfflineChats();
    expect(store.readPending()).toEqual([]);
  });
});

describe('a chat the server refused', () => {
  it('is tried again once stuck is cleared (app open, connection back)', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    db.failNext = { code: '42501', message: 'denied', status: 403 };
    await pushOfflineChats();
    expect(store.pendingChat(chat.id)?.stuck).toBe(true);
    await pushOfflineChats();
    expect(db.turns).toEqual([]);
    store.retryStuck();
    await pushOfflineChats();
    expect(store.readPending()).toEqual([]);
    expect(db.turns).toHaveLength(1);
  });

  it('never holds a turn the server answered for a chat the server has', async () => {
    store.trackServerChat('srv');
    db.chats.push({ id: 'srv' });
    await persistTurn('srv', 0, input('mine'), away());
    store.markStuck('srv');
    const save = vi.fn().mockResolvedValue({ id: 'new', position: 1 });
    await persistTurn('srv', 1, input('later', false), save);
    expect(save).toHaveBeenCalledOnce();
    expect(store.pendingChat('srv')?.turns).toHaveLength(1);
  });

  it('sends only the chat of the turn before saving it', async () => {
    const mine = store.startOfflineChat({ title: 'Mine' });
    await persistTurn(mine.id, 0, input('mine'), away());
    const other = store.startOfflineChat({ title: 'Other' });
    await persistTurn(other.id, 0, input('other'), away());
    const save = vi.fn().mockResolvedValue({ id: 'new', position: 1 });
    await persistTurn(mine.id, 1, input('later', false), save);
    expect(db.chats.map((c) => c.id)).toEqual([mine.id]);
    expect(store.pendingChat(other.id)).toBeDefined();
  });
});

describe('two tabs pushing', () => {
  it('runs under one lock name when the browser has locks', async () => {
    const request = vi.fn(async (_name: string, run: () => Promise<unknown>) => run());
    vi.stubGlobal('navigator', { locks: { request } });
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    await pushOfflineChats();
    expect(request).toHaveBeenCalledWith('cache-ai-offline-push', expect.any(Function));
    vi.unstubAllGlobals();
  });

  it('does not delete a chat another tab just pushed and removed', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    // the other tab finishes this chat while this one is between its upsert and its turns
    db.onUpsert = () => store.forgetPending(chat.id);
    await pushOfflineChats();
    expect(db.chats.map((c) => c.id)).toEqual([chat.id]);
  });

  it('removes the server chat only for a chat deleted in Recent, and keeps no text of it', async () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    await persistTurn(chat.id, 0, input('one'), away());
    store.dropPending(chat.id);
    expect(store.pendingChat(chat.id)).toBeUndefined();
    expect(store.readPending()).toEqual([expect.objectContaining({ deleted: true, turns: [] })]);
    db.chats.push({ id: chat.id });
    await pushOfflineChats();
    expect(db.chats).toEqual([]);
    expect(store.readPending()).toEqual([]);
  });
});

describe('versions of a pending turn', () => {
  it('are unique, so a stale removal cannot match a newer save', () => {
    const chat = store.startOfflineChat({ title: 'Q' });
    const first = store.savePendingTurn(chat.id, 0, input('one'));
    const v1 = store.pendingChat(chat.id)?.turns[0]?.version;
    store.updatePending(chat.id, (c) => ({ ...c, turns: [] }));
    store.savePendingTurn(chat.id, 0, input('again'), first.id);
    const v2 = store.pendingChat(chat.id)?.turns[0]?.version;
    expect(v1).toBeDefined();
    expect(v2).toBeDefined();
    expect(v2).not.toEqual(v1);
  });
});

describe('a kept question after a wipe', () => {
  it('is not written by a run that started before it', () => {
    const q = { id: 'k', chatId: null, q: 'later', mode: 'ask' as const, createdAt: '' };
    const epoch = aiLocalEpoch();
    clearAiLocal();
    keepQuestion(q, epoch);
    expect(listKept()).toEqual([]);
    keepQuestion(q, aiLocalEpoch());
    expect(listKept()).toHaveLength(1);
  });
});
