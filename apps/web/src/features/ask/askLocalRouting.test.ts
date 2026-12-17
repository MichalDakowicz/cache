import { ApiError, clearAiLocal, type KeptQuestion } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  researchStream: vi.fn(),
  saveTurn: vi.fn(),
  persistTurn: vi.fn(),
  keepQuestion: vi.fn(),
  pendingChat: vi.fn(),
  dropKept: vi.fn(),
  createChat: vi.fn(),
  startOfflineChat: vi.fn(),
  trackServerChat: vi.fn(),
  getChat: vi.fn(),
  getChatWithPending: vi.fn(),
  pushOfflineChats: vi.fn(),
  deleteChat: vi.fn(),
  runLocal: vi.fn(),
}));
// the workspace an Ask goes out in is not what these tests are about
vi.mock('../workspaces/searchScope', () => ({
  resolveAskScope: async () => ({ workspace: null, folder: null }),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));
const ready = vi.hoisted(() => ({ localReady: vi.fn() }));
vi.mock('./localAi', async (orig) => ({ ...(await orig<object>()), ...ready }));
vi.mock('../ai/ownStatus', () => ({
  ownView: () => ({
    chatModel: 'llama3.2:3b',
    url: 'http://127.0.0.1:11434',
    chatModels: [
      { name: 'llama3.2:3b', size: 2e9, contextMax: 32768, thinks: false, tools: false },
      { name: 'qwen3:8b', size: 5e9, contextMax: 32768, thinks: true, tools: true },
    ],
  }),
}));
vi.mock('../sync/writes', () => ({ readRow: vi.fn(async () => null) }));
vi.mock('../../lib/nav', () => ({ navigate: vi.fn() }));

import { askKept, retryTurn, sendQuestion } from './askActions';
import { dropAllRuns, FIND_KEY } from './askRuns';
import { getRun } from './askRunStore';
import { flush } from './askRunsFixtures';

const getRunOf = (key: string) => getRun(key === FIND_KEY ? key : key + ':0');

const settings = {
  model: 'qwen3:8b',
  contextK: 8 as const,
  think: 'off' as const,
  web: true,
  tools: [] as string[],
};
// eslint-disable-next-line require-yield
async function* down(): AsyncGenerator<never> {
  throw new ApiError('down', 503, 'ollama_unreachable');
}
const ask = (over: Record<string, unknown> = {}) =>
  sendQuestion({
    q: 'where?',
    mode: 'ask',
    settings,
    chatId: null,
    turns: [],
    offline: false,
    ...over,
  });

beforeEach(() => {
  dropAllRuns();
  vi.clearAllMocks();
  ready.localReady.mockResolvedValue(true);
  core.createChat.mockResolvedValue({ id: 'srv' });
  core.startOfflineChat.mockReturnValue({ id: 'mine' });
  core.persistTurn.mockResolvedValue({ id: 't' });
  core.deleteChat.mockResolvedValue(undefined);
  core.getChat.mockResolvedValue(null);
  core.getChatWithPending.mockResolvedValue(null);
  core.pushOfflineChats.mockResolvedValue(0);
  core.pendingChat.mockReturnValue(undefined);
  core.askStream.mockImplementation(async function* () {
    yield { t: 'done' };
  });
  core.runLocal.mockImplementation(async (_run: unknown, send: (e: object) => void) => {
    send({ t: 'searched', total: 3 });
    send({ t: 'sources', items: [], meaning: false });
    send({ t: 'writing', model: 'llama3.2:3b' });
    send({ t: 'token', d: 'hi' });
    send({ t: 'done' });
  });
});

describe('where a question is answered', () => {
  it('goes to the server when it can be reached, even with Ollama ready here', async () => {
    await ask();
    await flush();
    expect(core.askStream).toHaveBeenCalled();
    expect(core.runLocal).not.toHaveBeenCalled();
    expect(core.createChat).toHaveBeenCalled();
  });

  it('answers on this computer, in a chat made here, when the server is away and Ollama is ready', async () => {
    await ask({ offline: true });
    await flush();
    expect(core.createChat).not.toHaveBeenCalled();
    expect(core.startOfflineChat).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'where?', model: null }),
    );
    expect(core.askStream).not.toHaveBeenCalled();
    expect(core.keepQuestion).not.toHaveBeenCalled();
    expect(core.runLocal).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'llama3.2:3b', mode: 'ask', web: true }),
      expect.anything(),
      expect.anything(),
    );
    expect(getRunOf('mine')).toMatchObject({ state: 'done', local: true, answer: 'hi' });
    expect(core.persistTurn).toHaveBeenCalledWith(
      'mine',
      0,
      expect.objectContaining({ local: true, answer: 'hi' }),
      expect.anything(),
      expect.objectContaining({ epoch: expect.any(Number) }),
    );
  });

  it('answers with the model picked for this chat here, else the one set for this device', async () => {
    await ask({ offline: true, settings: { ...settings, localModel: 'qwen3:8b' } });
    await flush();
    expect(core.runLocal).toHaveBeenLastCalledWith(
      expect.objectContaining({ model: 'qwen3:8b' }),
      expect.anything(),
      expect.anything(),
    );
    await ask({ offline: true, settings: { ...settings, localModel: 'gone:1b' } });
    await flush();
    expect(core.runLocal).toHaveBeenLastCalledWith(
      expect.objectContaining({ model: 'llama3.2:3b' }),
      expect.anything(),
      expect.anything(),
    );
  });

  it('sends the chat to the server right after a local answer was saved, if the server may be back', async () => {
    await ask({ offline: true });
    await flush();
    expect(core.pushOfflineChats).toHaveBeenCalled();
  });

  it('Try again passes the id of the saved turn it replaces', async () => {
    const turn = {
      key: 'saved:0',
      position: 0,
      question: 'where?',
      mode: 'ask' as const,
      savedId: 'S',
    };
    retryTurn(turn as never, 'srv', [turn as never], settings);
    await flush();
    await flush();
    expect(core.persistTurn).toHaveBeenCalledWith(
      'srv',
      0,
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ retryOf: 'S' }),
    );
  });

  it('Ask now on a question kept in a chat made here sends that chat first and keeps using it', async () => {
    const calls: string[] = [];
    core.pushOfflineChats.mockImplementation(async () => {
      calls.push('push');
      return 0;
    });
    core.getChatWithPending.mockImplementation(async () => {
      calls.push('read');
      return { id: 'mine', title: 't', web: false, tools: [], turns: [] };
    });
    await askKept({ id: 'k', chatId: 'mine', q: 'kept', mode: 'ask', createdAt: '' }, settings);
    await flush();
    expect(calls).toEqual(['push', 'read']);
    expect(core.createChat).not.toHaveBeenCalled();
    expect(getRunOf('mine')).toBeDefined();
  });

  it('answers Find here too, without a chat', async () => {
    await ask({ offline: true, mode: 'find' });
    await flush();
    expect(core.runLocal).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'find' }),
      expect.anything(),
      expect.anything(),
    );
    expect(getRunOf(FIND_KEY)).toMatchObject({ local: true });
    expect(core.startOfflineChat).not.toHaveBeenCalled();
  });

  it('keeps the question when the server is away and Ollama here is not ready', async () => {
    ready.localReady.mockResolvedValue(false);
    await ask({ offline: true });
    expect(core.keepQuestion).toHaveBeenCalledWith(expect.objectContaining({ q: 'where?' }));
    expect(core.runLocal).not.toHaveBeenCalled();
  });

  it('answers here when the server fails before any token', async () => {
    core.askStream.mockImplementation(down);
    await ask();
    await flush();
    expect(core.runLocal).toHaveBeenCalled();
    expect(core.keepQuestion).not.toHaveBeenCalled();
    expect(getRunOf('srv')).toMatchObject({ state: 'done', local: true });
  });

  it('keeps the question when the server fails and Ollama here is not ready', async () => {
    ready.localReady.mockResolvedValue(false);
    core.askStream.mockImplementation(down);
    await ask();
    await flush();
    expect(core.runLocal).not.toHaveBeenCalled();
    expect(core.keepQuestion).toHaveBeenCalled();
  });

  it('never answers a question kept earlier here by itself', async () => {
    core.askStream.mockImplementation(down);
    const kept: KeptQuestion = {
      id: 'k',
      chatId: null,
      q: 'old?',
      mode: 'ask',
      createdAt: '2026-11-12T10:00:00Z',
    };
    await askKept(kept, settings);
    await flush();
    expect(core.askStream).toHaveBeenCalled();
    expect(core.runLocal).not.toHaveBeenCalled();
    expect(core.keepQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'old?' }),
      expect.any(Number),
    );
  });

  it('notes a server chat before a follow-up is answered here', async () => {
    await ask({ offline: true, chatId: 'srv' });
    await flush();
    expect(core.trackServerChat).toHaveBeenCalledWith('srv');
    expect(core.startOfflineChat).not.toHaveBeenCalled();
    expect(getRunOf('srv')).toMatchObject({ local: true });
  });
  it('keeps nothing when this device was wiped while it waited for Ollama here', async () => {
    ready.localReady.mockImplementation(async () => {
      clearAiLocal();
      return false;
    });
    core.askStream.mockImplementation(down);
    await ask();
    await flush();
    expect(core.keepQuestion).not.toHaveBeenCalled();
    expect(core.runLocal).not.toHaveBeenCalled();
  });

  it('sends a held server answer at once, not at the next reconnect', async () => {
    core.pendingChat.mockReturnValue({ id: 'srv' });
    await ask();
    await flush();
    expect(core.pushOfflineChats).toHaveBeenCalled();
  });

  it('does not push after a server answer when nothing waits', async () => {
    await ask();
    await flush();
    expect(core.pushOfflineChats).not.toHaveBeenCalled();
  });
});
