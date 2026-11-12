import type { AskEvent } from '@cache/core';
import { ApiError } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  saveTurn: vi.fn(),
  keepQuestion: vi.fn(),
  deleteChat: vi.fn(),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));

import {
  dropAllRuns,
  FIND_KEY,
  freePosition,
  runKey,
  runsOf,
  startRun,
  stopRun,
  type RunInit,
} from './askRuns';

const init = (over: Partial<RunInit> = {}): RunInit => ({
  key: runKey('c', 0),
  chatId: 'c',
  position: 0,
  mode: 'ask',
  question: 'q?',
  settings: { model: 'm', contextK: 8, think: 'off' },
  history: [],
  about: undefined,
  fresh: false,
  ...over,
});

async function* events(list: (AskEvent | Error)[]): AsyncGenerator<AskEvent> {
  for (const e of list) {
    if (e instanceof Error) throw e;
    yield e;
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  dropAllRuns();
  vi.clearAllMocks();
  core.saveTurn.mockResolvedValue({ id: 'turn-1' });
  core.deleteChat.mockResolvedValue(undefined);
});

describe('startRun', () => {
  it('collects steps, sources and the answer, then saves it as done', async () => {
    core.askStream.mockReturnValue(
      events([
        { t: 'searched', total: 12 },
        {
          t: 'sources',
          meaning: true,
          items: [{ n: 1, kind: 'doc', id: 'd', title: 'T', heading: '', snippet: 's', line: 3 }],
        },
        { t: 'writing', model: 'm' },
        { t: 'token', d: 'Hello ' },
        { t: 'token', d: 'there [1]' },
        { t: 'done' },
      ]),
    );
    startRun(init());
    await flush();
    const run = runsOf('c')[0];
    expect(run).toMatchObject({
      state: 'done',
      answer: 'Hello there [1]',
      searched: 12,
      savedId: 'turn-1',
    });
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'done', fromNotes: true }),
    );
  });

  it('Find ends after the sources and saves nothing', async () => {
    core.askStream.mockReturnValue(
      events([
        { t: 'searched', total: 1 },
        { t: 'sources', meaning: false, items: [] },
        { t: 'done' },
      ]),
    );
    startRun(init({ key: FIND_KEY, chatId: null, mode: 'find' }));
    await flush();
    expect(core.saveTurn).not.toHaveBeenCalled();
  });

  it('keeps the partial answer and saves it as failed when the stream breaks', async () => {
    core.askStream.mockReturnValue(
      events([{ t: 'token', d: 'half' }, new ApiError('Connection lost', 0, '')]),
    );
    startRun(init());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'failed', answer: 'half' });
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'failed' }),
    );
  });

  it('keeps the question on this device when Ollama is unreachable before any token', async () => {
    core.askStream.mockReturnValue(events([{ t: 'error', code: 'ollama_unreachable' }]));
    startRun(init({ fresh: true }));
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'needs-server' });
    expect(core.keepQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'q?', chatId: null, mode: 'ask' }),
    );
    expect(core.deleteChat).toHaveBeenCalledWith('c');
    expect(core.saveTurn).not.toHaveBeenCalled();
  });

  it('treats a request that never arrived like the server being away, until a token came', async () => {
    core.askStream.mockReturnValue(events([new ApiError('Network error', 0, '')]));
    startRun(init());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'needs-server' });
  });

  it('a thinking model that loses the connection keeps its answer stopped, not kept for later', async () => {
    core.askStream.mockReturnValue(
      events([
        { t: 'searched', total: 3 },
        { t: 'think', d: 'hm' },
        new ApiError('Connection lost', 0, ''),
      ]),
    );
    startRun(init());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'failed' });
    expect(core.keepQuestion).not.toHaveBeenCalled();
  });

  it('keeps a fresh chat when a follow-up is already queued in it', async () => {
    let fail: () => void = () => undefined;
    core.askStream.mockImplementationOnce(() =>
      (async function* () {
        await new Promise<void>((r) => (fail = r));
        yield { t: 'error', code: 'ollama_unreachable' } as AskEvent;
      })(),
    );
    core.askStream.mockImplementationOnce(() => events([]));
    startRun(init({ fresh: true }));
    startRun(init({ key: runKey('c', 1), position: 1, question: 'next' }));
    fail();
    await flush();
    expect(core.deleteChat).not.toHaveBeenCalled();
    expect(core.keepQuestion).toHaveBeenCalledWith(expect.objectContaining({ chatId: 'c' }));
  });

  it('records the model the server wrote with', async () => {
    core.askStream.mockReturnValue(
      events([{ t: 'writing', model: 'gemma' }, { t: 'token', d: 'a' }, { t: 'done' }]),
    );
    startRun(init({ settings: { model: '', contextK: 8, think: 'off' } }));
    await flush();
    expect(core.saveTurn).toHaveBeenCalledWith('c', 0, expect.objectContaining({ model: 'gemma' }));
  });

  it('never replaces a different question: the next free position is used', () => {
    core.askStream.mockReturnValue(events([]));
    startRun(init({ question: 'first' }));
    expect(freePosition('c', 0, 'second')).toBe(1);
    expect(freePosition('c', 0, 'first')).toBe(0);
  });

  it('treats a 503 as the server being away', async () => {
    core.askStream.mockReturnValue(events([new ApiError('down', 503, 'ollama_unreachable')]));
    startRun(init());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'needs-server' });
    expect(core.deleteChat).not.toHaveBeenCalled();
  });

  it('Stop keeps what arrived and saves it as stopped', async () => {
    core.askStream.mockImplementation((_req: unknown, signal: AbortSignal) =>
      (async function* () {
        yield { t: 'token', d: 'part' } as AskEvent;
        await new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))),
        );
      })(),
    );
    startRun(init());
    await flush();
    stopRun(runKey('c', 0));
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'stopped', answer: 'part' });
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'stopped' }),
    );
  });

  it('a retry replaces the run at its key and the old stream cannot touch it', async () => {
    core.askStream.mockReturnValueOnce(events([{ t: 'token', d: 'old' }, { t: 'done' }]));
    core.askStream.mockReturnValueOnce(events([{ t: 'token', d: 'new' }, { t: 'done' }]));
    startRun(init());
    startRun(init());
    await flush();
    expect(runsOf('c')).toHaveLength(1);
    expect(runsOf('c')[0]?.answer).toBe('new');
  });

  it('measures thinking time from the first to the last delta, at least 1 s', async () => {
    core.askStream.mockReturnValue(
      events([
        { t: 'think', d: 'hm' },
        { t: 'think', d: 'mm' },
        { t: 'token', d: 'a' },
        { t: 'done' },
      ]),
    );
    startRun(init());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ thinking: 'hmmm', thinkSeconds: 1 });
  });
});
