import type { Chat } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  researchStream: vi.fn(),
  saveTurn: vi.fn(),
  keepQuestion: vi.fn(),
  dropKept: vi.fn(),
  createChat: vi.fn(),
  getChatWithPending: vi.fn(),
  pushOfflineChats: vi.fn(async () => 0),
  deleteChat: vi.fn(),
}));
// the workspace an Ask goes out in is not what these tests are about
vi.mock('../workspaces/searchScope', () => ({
  resolveAskScope: async () => ({ workspace: null, folder: null }),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));
const rows = vi.hoisted(() => ({
  readRow: vi.fn(async () => null as Record<string, unknown> | null),
}));
vi.mock('../sync/writes', () => rows);
vi.mock('../../lib/nav', () => ({ navigate: vi.fn() }));

import { askKept, forgetAbout, forgetAbouts, retryTurn, sendQuestion } from './askActions';
import { dropAllRuns, runsOf } from './askRuns';
import { mergeTurns } from './turnViews';

const settings = {
  model: 'm',
  contextK: 8 as const,
  think: 'off' as const,
  web: false,
  tools: [] as string[],
};

/** A stream that never ends, so the run stays live. */
const hang = () =>
  (async function* () {
    yield await new Promise<never>(() => undefined);
  })();

const chat = (turns: number): Chat => ({
  id: 'c',
  title: 't',
  model: null,
  contextK: null,
  think: null,
  web: false,
  tools: [],
  createdAt: '',
  updatedAt: '',
  turns: Array.from({ length: turns }, (_, i) => ({
    id: `t${i}`,
    position: i,
    question: `q${i}`,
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
  })),
});

beforeEach(() => {
  dropAllRuns();
  forgetAbouts();
  vi.clearAllMocks();
  core.askStream.mockImplementation(hang);
  core.researchStream.mockImplementation(() => new Promise(() => undefined));
});

describe('sendQuestion', () => {
  it('counts a live follow-up when picking the next position', async () => {
    const base = { mode: 'ask' as const, settings, chatId: 'c', offline: false };
    await sendQuestion({ ...base, q: 'one', turns: mergeTurns(chat(1), []) });
    await sendQuestion({ ...base, q: 'two', turns: mergeTurns(chat(1), []) });
    expect(runsOf('c').map((r) => [r.position, r.question])).toEqual([
      [1, 'one'],
      [2, 'two'],
    ]);
  });

  it('keeps the question and creates nothing when offline', async () => {
    await sendQuestion({
      q: 'later',
      mode: 'ask',
      settings,
      chatId: null,
      turns: [],
      offline: true,
    });
    expect(core.createChat).not.toHaveBeenCalled();
    expect(core.keepQuestion).toHaveBeenCalledWith(expect.objectContaining({ q: 'later' }));
  });

  it('sends the chat context with every follow-up, from memory', async () => {
    core.createChat.mockResolvedValue({ id: 'c' });
    await sendQuestion({
      q: 'first',
      mode: 'ask',
      settings,
      about: { kind: 'doc', id: 'd' },
      chatId: null,
      turns: [],
      offline: false,
    });
    await sendQuestion({
      q: 'again',
      mode: 'ask',
      settings,
      chatId: 'c',
      turns: mergeTurns(null, runsOf('c')),
      offline: false,
    });
    expect(core.askStream).toHaveBeenLastCalledWith(
      expect.objectContaining({ about: { kind: 'doc', id: 'd' } }),
      expect.anything(),
    );
  });
});

describe('chat context', () => {
  const send = (chatId: string | null, about?: { text: string }) =>
    sendQuestion({
      q: 'q',
      mode: 'ask',
      settings,
      about,
      chatId,
      turns: [],
      offline: false,
    });

  it('is stored for an existing chat that has none, and gone once the chat is', async () => {
    await send('c', { text: 'sel' });
    await send('c');
    expect(core.askStream).toHaveBeenLastCalledWith(
      expect.objectContaining({ about: { text: 'sel' } }),
      expect.anything(),
    );
    forgetAbout('c');
    await send('c');
    expect(core.askStream.mock.calls.at(-1)?.[0]).not.toHaveProperty('about');
  });

  it('comes with a kept question sent into an existing chat', async () => {
    core.getChatWithPending.mockResolvedValue(chat(1));
    await askKept(
      { id: 'k', chatId: 'c', q: 'kept', mode: 'ask', about: { text: 'sel' }, createdAt: '' },
      settings,
    );
    await send('c');
    expect(core.askStream).toHaveBeenLastCalledWith(
      expect.objectContaining({ about: { text: 'sel' } }),
      expect.anything(),
    );
  });
});

describe('askKept', () => {
  it('goes into the kept question chat after its live follow-up, and drops it from the device', async () => {
    core.getChatWithPending.mockResolvedValue(chat(1));
    await sendQuestion({
      q: 'live',
      mode: 'ask',
      settings,
      chatId: 'c',
      turns: mergeTurns(chat(1), []),
      offline: false,
    });
    await askKept({ id: 'k', chatId: 'c', q: 'kept', mode: 'ask', createdAt: '' }, settings);
    expect(core.createChat).not.toHaveBeenCalled();
    expect(runsOf('c').map((r) => [r.position, r.question])).toEqual([
      [1, 'live'],
      [2, 'kept'],
    ]);
    expect(core.dropKept).toHaveBeenCalledWith('k');
  });

  it('makes a chat only when the kept question had none', async () => {
    core.createChat.mockResolvedValue({ id: 'new' });
    await askKept({ id: 'k', chatId: null, q: 'kept', mode: 'ask', createdAt: '' }, settings);
    expect(core.createChat).toHaveBeenCalledTimes(1);
    expect(runsOf('new')).toHaveLength(1);
  });
});

describe('research', () => {
  it('starts a research chat with the web flag of the chat, and researches', async () => {
    core.createChat.mockResolvedValue({ id: 'r' });
    await sendQuestion({
      q: 'raid?',
      mode: 'research',
      settings: { ...settings, web: true },
      chatId: null,
      turns: [],
      offline: false,
    });
    expect(core.createChat).toHaveBeenCalledWith(expect.objectContaining({ web: true }));
    expect(runsOf('r')[0]).toMatchObject({ mode: 'research' });
    expect(core.researchStream).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'research', web: true }),
      expect.any(Function),
      expect.anything(),
    );
    expect(core.askStream).not.toHaveBeenCalled();
  });

  it('keeps a research question with its mode when offline', async () => {
    await sendQuestion({
      q: 'later',
      mode: 'research',
      settings,
      chatId: null,
      turns: [],
      offline: true,
    });
    expect(core.keepQuestion).toHaveBeenCalledWith(expect.objectContaining({ mode: 'research' }));
  });

  it('Ask now sends a kept research question as research with the chat web flag', async () => {
    core.getChatWithPending.mockResolvedValue({ ...chat(1), web: true });
    await askKept(
      { id: 'k', chatId: 'c', q: 'kept', mode: 'research', createdAt: '' },
      { ...settings, web: false },
      true,
    );
    expect(core.researchStream).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'research', web: true }),
      expect.any(Function),
      expect.anything(),
    );
  });

  it('Ask now sends a kept question with the web choice it was asked with, not the chat flag', async () => {
    core.getChatWithPending.mockResolvedValue({ ...chat(1), web: true });
    await askKept(
      { id: 'k', chatId: 'c', q: 'kept', mode: 'research', web: false, createdAt: '' },
      { ...settings, web: true },
      true,
    );
    expect(core.researchStream).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'research', web: false }),
      expect.any(Function),
      expect.anything(),
    );
  });

  it('keeps the web choice with an offline research question, and Ask now uses it for a new chat', async () => {
    await sendQuestion({
      q: 'later',
      mode: 'research',
      settings: { ...settings, web: true },
      chatId: null,
      turns: [],
      offline: true,
    });
    const kept = core.keepQuestion.mock.calls.at(-1)?.[0];
    expect(kept).toMatchObject({ mode: 'research', web: true });
    core.createChat.mockResolvedValue({ id: 'nr' });
    await askKept(kept, { ...settings, web: false });
    expect(core.createChat).toHaveBeenCalledWith(expect.objectContaining({ web: true }));
    expect(core.researchStream).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'research', web: true }),
      expect.any(Function),
      expect.anything(),
    );
  });

  it('Try again reruns a research turn as research, in place', async () => {
    const turns = mergeTurns(
      {
        ...chat(1),
        turns: [
          { ...chat(1).turns[0]!, mode: 'research', research: null, state: 'failed' as const },
        ],
      },
      [],
    );
    retryTurn(turns[0]!, 'c', turns, { ...settings, web: true });
    await vi.waitFor(() => expect(core.researchStream).toHaveBeenCalled());
    expect(runsOf('c')[0]).toMatchObject({ mode: 'research', position: 0 });
  });
});
