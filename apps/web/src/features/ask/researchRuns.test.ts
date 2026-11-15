import type { AskEvent } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  researchStream: vi.fn(),
  saveTurn: vi.fn(),
  keepQuestion: vi.fn(),
  deleteChat: vi.fn(),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));

import { dropAllRuns, runKey, runsOf, startRun, stopRun } from './askRuns';
import { flush, init } from './askRunsFixtures';

beforeEach(() => {
  dropAllRuns();
  vi.clearAllMocks();
  core.saveTurn.mockResolvedValue({ id: 'turn-1' });
  core.deleteChat.mockResolvedValue(undefined);
});

describe('research runs', () => {
  const web = (n: number, host: string) => ({
    n,
    kind: 'web' as const,
    url: `https://${host}/p`,
    host,
    title: host,
    snippet: 's',
  });
  const note = {
    n: 1,
    kind: 'note' as const,
    id: 'n',
    title: 'NAS',
    heading: '',
    snippet: 's',
    line: null,
  };
  const research = (list: AskEvent[]) =>
    core.researchStream.mockImplementation(
      async (_req: unknown, onEvent: (e: AskEvent) => void) => {
        for (const e of list) onEvent(e);
      },
    );

  it('collects the steps and numbers the pages after the notes, then saves the facts', async () => {
    research([
      { t: 'searched', total: 9 },
      { t: 'sources', meaning: true, items: [note] },
      { t: 'query', q: 'raid 1 backup' },
      { t: 'query', q: 'offsite nas' },
      { t: 'reading', total: 3, hosts: ['a.com', 'b.org', 'c.net'] },
      { t: 'web', tried: 3, items: [web(2, 'a.com'), web(3, 'b.org')] },
      { t: 'writing', model: 'm' },
      { t: 'token', d: '## Short answer [2]' },
      { t: 'done' },
    ]);
    startRun(
      init({
        mode: 'research',
        settings: { model: 'm', contextK: 8, think: 'off', web: true, tools: [] },
      }),
    );
    await flush();
    const run = runsOf('c')[0];
    expect(run?.sources?.map((s) => s.n)).toEqual([1, 2, 3]);
    expect(run?.research).toMatchObject({
      queries: ['raid 1 backup', 'offsite nas'],
      read: { tried: 3, total: 3, count: 2, hosts: ['a.com', 'b.org'] },
    });
    expect(core.researchStream).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'research', web: true }),
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(core.askStream).not.toHaveBeenCalled();
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({
        mode: 'research',
        state: 'done',
        fromNotes: true,
        research: {
          queries: ['raid 1 backup', 'offsite nas'],
          tried: 3,
          announced: 3,
          read: 2,
          reported: true,
          hosts: ['a.com', 'b.org'],
          webOff: false,
          searchFailed: false,
        },
      }),
    );
    expect(JSON.stringify(core.saveTurn.mock.calls[0])).not.toContain('"text"');
  });

  it('records a web-off run and a failed search', async () => {
    research([{ t: 'sources', meaning: true, items: [] }, { t: 'weboff' }, { t: 'done' }]);
    startRun(init({ mode: 'research' }));
    await flush();
    expect(runsOf('c')[0]?.research?.webOff).toBe(true);
    research([
      { t: 'sources', meaning: true, items: [] },
      { t: 'query', q: 'q' },
      { t: 'searchfail' },
      { t: 'done' },
    ]);
    startRun(init({ mode: 'research' }));
    await flush();
    expect(core.saveTurn).toHaveBeenLastCalledWith(
      'c',
      0,
      expect.objectContaining({ research: expect.objectContaining({ searchFailed: true }) }),
    );
  });

  it('keeps a stopped research with its partial answer and saves it as research', async () => {
    core.researchStream.mockImplementation(
      (_req: unknown, onEvent: (e: AskEvent) => void, signal: AbortSignal) =>
        new Promise<void>((_ok, fail) => {
          onEvent({ t: 'token', d: 'part' });
          signal.addEventListener('abort', () => fail(new DOMException('x', 'AbortError')));
        }),
    );
    startRun(init({ mode: 'research' }));
    await flush();
    stopRun(runKey('c', 0));
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'stopped', answer: 'part' });
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({ mode: 'research', state: 'stopped' }),
    );
  });

  it('keeps a research question for later with its mode and web choice when the server is away', async () => {
    research([{ t: 'error', code: 'ollama_unreachable' }]);
    startRun(
      init({
        mode: 'research',
        fresh: true,
        settings: { model: 'm', contextK: 8, think: 'off', web: true, tools: [] },
      }),
    );
    await flush();
    expect(core.keepQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'research', web: true }),
      expect.any(Number),
    );
  });

  it('saves once as done when the stream throws after done was handled', async () => {
    core.researchStream.mockImplementation(
      async (_req: unknown, onEvent: (e: AskEvent) => void) => {
        onEvent({ t: 'token', d: 'answer' });
        onEvent({ t: 'done' });
        throw new Error('connection reset');
      },
    );
    startRun(init({ mode: 'research' }));
    await flush();
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'done', answer: 'answer' });
    expect(core.saveTurn).toHaveBeenCalledTimes(1);
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'done', answer: 'answer' }),
    );
  });
});
