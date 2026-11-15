import { ApiError, type KeptQuestion } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  researchStream: vi.fn(),
  saveTurn: vi.fn(),
  persistTurn: vi.fn(),
  keepQuestion: vi.fn(),
  dropKept: vi.fn(),
  createChat: vi.fn(),
  startOfflineChat: vi.fn(),
  trackServerChat: vi.fn(),
  getChat: vi.fn(),
  deleteChat: vi.fn(),
  runLocal: vi.fn(),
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
    ],
  }),
}));
vi.mock('../sync/writes', () => ({ readRow: vi.fn(async () => null) }));
vi.mock('../../lib/nav', () => ({ navigate: vi.fn() }));

import { askKept, sendQuestion } from './askActions';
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
    );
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
    expect(core.keepQuestion).toHaveBeenCalledWith(expect.objectContaining({ q: 'old?' }));
  });

  it('notes a server chat before a follow-up is answered here', async () => {
    await ask({ offline: true, chatId: 'srv' });
    await flush();
    expect(core.trackServerChat).toHaveBeenCalledWith('srv');
    expect(core.startOfflineChat).not.toHaveBeenCalled();
    expect(getRunOf('srv')).toMatchObject({ local: true });
  });
});
