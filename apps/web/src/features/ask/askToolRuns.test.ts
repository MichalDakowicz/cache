import type { AskEvent, ToolSource } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  researchStream: vi.fn(),
  saveTurn: vi.fn(),
  keepQuestion: vi.fn(),
  deleteChat: vi.fn(),
  toolsForRequest: vi.fn(),
  dropPending: vi.fn(),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => null }));

import {
  abandonWaiting,
  dropAllRuns,
  resumeRun,
  runKey,
  runsOf,
  startRun,
  stopRun,
} from './askRuns';
import { events, flush, init } from './askRunsFixtures';
import { mergeTurns, type TurnView } from './turnViews';

const tool = (n: number, over: Partial<ToolSource> = {}): ToolSource => ({
  n,
  kind: 'tool',
  server: 'homeserver',
  tool: 'disk_usage',
  args: { path: '/' },
  summary: 'ok',
  text: 'ok',
  ...over,
});
const web = (n: number) => ({
  n,
  kind: 'web' as const,
  url: 'https://a.test',
  host: 'a.test',
  title: 'A',
  snippet: '',
});
const note = {
  n: 1,
  kind: 'note' as const,
  id: 'n',
  title: 'NAS',
  heading: '',
  snippet: '',
  line: null,
};
const approve = {
  t: 'approve',
  id: 'p1',
  server: 'homeserver',
  tool: 'restart',
  args: { name: 'x' },
  readOnly: false,
} as const;
const withTools = () =>
  init({ settings: { model: 'm', contextK: 8, think: 'off', web: false, tools: ['s1'] } });

beforeEach(() => {
  dropAllRuns();
  vi.clearAllMocks();
  core.saveTurn.mockResolvedValue({ id: 'turn-1' });
  core.dropPending.mockResolvedValue(undefined);
  core.toolsForRequest.mockResolvedValue({ tools: [{ id: 's1' }], skipped: [] });
});

describe('tool events', () => {
  it('sends the chat and tools, and numbers the result after notes and web', async () => {
    core.researchStream.mockImplementation(async (_r: unknown, on: (e: AskEvent) => void) => {
      on({ t: 'sources', meaning: true, items: [note] });
      on({ t: 'web', items: [web(2)], tried: 1 });
      on({ t: 'tool', server: 'homeserver', tool: 'disk_usage' });
      on({ t: 'toolresult', source: tool(3) });
      on({ t: 'toolfail', server: 'nas', tool: 'snap', reason: 'unreachable' });
      on({ t: 'denied', server: 'homeserver', tool: 'restart' });
      on({ t: 'token', d: 'x [3]' });
      on({ t: 'done' });
    });
    startRun({ ...withTools(), mode: 'research' });
    await flush();
    expect(core.researchStream.mock.calls[0]?.[0]).toMatchObject({
      mode: 'research',
      chat: 'c',
      tools: [{ id: 's1' }],
    });
    const run = runsOf('c')[0];
    expect(run?.sources?.map((s) => [s.n, s.kind])).toEqual([
      [1, 'note'],
      [2, 'web'],
      [3, 'tool'],
    ]);
    expect(run?.tools.map((s) => s.state)).toEqual(['ok', 'unreachable', 'denied']);
    expect(run?.calling).toBeNull();
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'done', tools: run?.tools }),
    );
  });

  it('shows a skipped step for a server left out while secrets are locked', async () => {
    core.toolsForRequest.mockResolvedValue({ tools: [], skipped: ['github'] });
    core.askStream.mockReturnValue(events([{ t: 'done' }]));
    startRun(withTools());
    await flush();
    expect(core.askStream.mock.calls[0]?.[0]).not.toHaveProperty('tools');
    expect(runsOf('c')[0]?.tools).toEqual([
      { server: 'github', tool: '', args: {}, state: 'skipped' },
    ]);
  });

  it('never asks for tools when none are switched on', async () => {
    core.askStream.mockReturnValue(events([{ t: 'done' }]));
    startRun(init());
    await flush();
    expect(core.toolsForRequest).not.toHaveBeenCalled();
  });
});

function savedWaiting(): TurnView {
  const [view] = mergeTurns(
    {
      id: 'c',
      title: 'c',
      model: null,
      contextK: null,
      think: null,
      web: false,
      tools: [],
      createdAt: '',
      updatedAt: '',
      turns: [
        {
          id: 't',
          position: 0,
          question: 'q?',
          answer: 'Before.',
          sources: [],
          state: 'waiting',
          fromNotes: false,
          model: 'm',
          mode: 'ask',
          research: null,
          tools: [
            {
              server: 'homeserver',
              tool: 'restart',
              args: { name: 'x' },
              state: 'pending',
              pendingId: 'p1',
            },
          ],
          createdAt: '',
        },
      ],
    },
    [],
    new Set(['p1']),
  );
  return view!;
}

describe('approval', () => {
  const wait = async () => {
    core.askStream.mockReturnValueOnce(events([{ t: 'token', d: 'Before. ' }, approve]));
    startRun(withTools());
    await flush();
  };
  const viewOf = (): TurnView => mergeTurns(null, runsOf('c'))[0]!;

  it('pauses on approve: waiting, the card data, the turn saved as waiting', async () => {
    await wait();
    expect(runsOf('c')[0]).toMatchObject({
      state: 'waiting',
      pending: { id: 'p1', server: 'homeserver', tool: 'restart', args: { name: 'x' } },
    });
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({
        state: 'waiting',
        answer: 'Before. ',
        tools: [expect.objectContaining({ state: 'pending', pendingId: 'p1' })],
      }),
    );
  });

  it('Allow once continues the same run with a plain decision and keeps the answer', async () => {
    await wait();
    core.askStream.mockReturnValueOnce(
      events([
        { t: 'toolresult', source: tool(1, { tool: 'restart' }) },
        { t: 'token', d: 'After.' },
        { t: 'done' },
      ]),
    );
    resumeRun(withTools(), { id: 'p1', allow: true }, viewOf());
    expect(runsOf('c')[0]).toMatchObject({
      state: 'running',
      calling: { server: 'homeserver', tool: 'restart' },
    });
    await flush();
    expect(core.askStream.mock.calls[1]?.[0]).toEqual({
      mode: 'ask',
      q: 'q?',
      chat: 'c',
      approval: { id: 'p1', allow: true },
      tools: [{ id: 's1' }],
    });
    expect(runsOf('c')).toHaveLength(1);
    expect(runsOf('c')[0]).toMatchObject({
      state: 'done',
      answer: 'Before. After.',
      pending: null,
    });
    expect(runsOf('c')[0]?.tools.map((s) => s.state)).toEqual(['ok']);
    expect(core.saveTurn).toHaveBeenLastCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'done', answer: 'Before. After.' }),
    );
  });

  it('Deny continues too, and the denied step comes from the server', async () => {
    await wait();
    core.askStream.mockReturnValueOnce(
      events([{ t: 'denied', server: 'homeserver', tool: 'restart' }, { t: 'done' }]),
    );
    resumeRun(withTools(), { id: 'p1', allow: false }, viewOf());
    await flush();
    expect(core.askStream.mock.calls[1]?.[0]).toMatchObject({ approval: { allow: false } });
    expect(runsOf('c')[0]?.tools.map((s) => s.state)).toEqual(['denied']);
  });

  it('not_found on a continuation ends as failed, not kept for later', async () => {
    await wait();
    core.askStream.mockReturnValueOnce(events([{ t: 'error', code: 'not_found' }]));
    resumeRun(withTools(), { id: 'p1', allow: true }, viewOf());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'failed', answer: 'Before. ' });
    expect(core.keepQuestion).not.toHaveBeenCalled();
  });

  it('Stop while waiting is Deny: the call is dropped and the turn saved as stopped', async () => {
    await wait();
    stopRun(runKey('c', 0));
    await flush();
    expect(core.dropPending).toHaveBeenCalledWith('c');
    expect(runsOf('c')[0]).toMatchObject({ state: 'stopped', pending: null });
    expect(runsOf('c')[0]?.tools.map((s) => s.state)).toEqual(['denied']);
    expect(core.saveTurn).toHaveBeenLastCalledWith(
      'c',
      0,
      expect.objectContaining({ state: 'stopped' }),
    );
  });

  it('a follow-up counts as Deny for a saved waiting turn of a reopened chat', async () => {
    await abandonWaiting('c', [savedWaiting()]);
    expect(core.dropPending).toHaveBeenCalledWith('c');
    expect(runsOf('c')[0]).toMatchObject({ state: 'stopped' });
    expect(core.saveTurn).toHaveBeenCalledWith(
      'c',
      0,
      expect.objectContaining({
        state: 'stopped',
        tools: [expect.objectContaining({ state: 'denied' })],
      }),
    );
  });

  it('Allow once on a saved waiting turn adopts it and goes on', async () => {
    core.askStream.mockReturnValueOnce(events([{ t: 'token', d: 'After.' }, { t: 'done' }]));
    resumeRun(withTools(), { id: 'p1', allow: true }, savedWaiting());
    await flush();
    expect(runsOf('c')[0]).toMatchObject({ state: 'done', answer: 'Before.After.' });
  });
});
