import type { AskEvent } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  askStream: vi.fn(),
  saveTurn: vi.fn(),
  keepQuestion: vi.fn(),
  deleteChat: vi.fn(),
  toolsForRequest: vi.fn(),
  dropPendingTurn: vi.fn(),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => null }));

import { dropAllRuns, resumeRun, runKey, runsOf, startRun, stopRun } from './askRuns';
import { markChatStale, onChatStale } from './askRunStore';
import { events, flush, init } from './askRunsFixtures';
import { mergeTurns } from './turnViews';

const approve = {
  t: 'approve',
  id: 'p1',
  server: 'homeserver',
  tool: 'restart',
  args: { name: 'x' },
  readOnly: false,
} as const;
const withTools = (position = 0) =>
  init({
    key: runKey('c', position),
    position,
    settings: { model: 'm', contextK: 8, think: 'off', web: false, tools: ['s1'] },
  });
const stale: string[] = [];
let off: () => void;

/** A request that never answers until it is aborted. */
const hang = (_req: unknown, signal: AbortSignal): AsyncGenerator<AskEvent> =>
  (async function* () {
    await new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(new Error('x'))),
    );
    yield { t: 'done' } as AskEvent;
  })();

beforeEach(() => {
  dropAllRuns();
  vi.clearAllMocks();
  stale.length = 0;
  off?.();
  off = onChatStale((id) => stale.push(id));
  core.saveTurn.mockResolvedValue({ id: 'turn-1' });
  core.dropPendingTurn.mockResolvedValue(true);
  core.toolsForRequest.mockResolvedValue({ tools: [{ id: 's1' }], skipped: [] });
});

async function wait(position = 0) {
  core.askStream.mockReturnValueOnce(events([{ t: 'token', d: 'Before. ' }, approve]));
  startRun(withTools(position));
  await flush();
}
const viewOf = () => mergeTurns(null, runsOf('c'))[0]!;

describe('a decision that arrives too late', () => {
  it('not_found on a continuation saves nothing: the run goes and the chat is read again', async () => {
    await wait();
    core.askStream.mockReturnValueOnce(events([{ t: 'error', code: 'not_found' }]));
    await resumeRun(withTools(), { id: 'p1', allow: true }, viewOf());
    await flush();
    expect(core.saveTurn).toHaveBeenCalledTimes(1);
    expect(runsOf('c')).toHaveLength(0);
    expect(stale).toEqual(['c']);
    expect(core.keepQuestion).not.toHaveBeenCalled();
  });

  it('Stop deletes only its own turn’s call', async () => {
    await wait(2);
    stopRun(runKey('c', 2));
    await flush();
    expect(core.dropPendingTurn).toHaveBeenCalledWith('c', 2);
    expect(runsOf('c')[0]).toMatchObject({ state: 'stopped' });
    expect(core.saveTurn).toHaveBeenCalledTimes(2);
  });

  it('when nothing was deleted the call was answered elsewhere: nothing is saved, the chat is read again', async () => {
    await wait();
    core.dropPendingTurn.mockResolvedValue(false);
    stopRun(runKey('c', 0));
    await flush();
    expect(core.saveTurn).toHaveBeenCalledTimes(1);
    expect(runsOf('c')).toHaveLength(0);
    expect(stale).toEqual(['c']);
  });

  it('a failing delete counts as nothing deleted', async () => {
    await wait();
    core.dropPendingTurn.mockRejectedValue(new Error('offline'));
    stopRun(runKey('c', 0));
    await flush();
    expect(core.saveTurn).toHaveBeenCalledTimes(1);
    expect(stale).toEqual(['c']);
  });
});

describe('position and orphans', () => {
  it('the first request of a chat with tools carries the position', async () => {
    core.askStream.mockImplementation(hang);
    startRun(withTools(3));
    await flush();
    expect(core.askStream.mock.calls[0]?.[0]).toMatchObject({
      chat: 'c',
      position: 3,
      tools: [{ id: 's1' }],
    });
    stopRun(runKey('c', 3));
    await flush();
  });

  it('a stopped turn that carried tools drops its own pending row', async () => {
    core.askStream.mockImplementation(hang);
    startRun(withTools(1));
    await flush();
    stopRun(runKey('c', 1));
    await flush();
    expect(core.dropPendingTurn).toHaveBeenCalledWith('c', 1);
    expect(runsOf('c')[0]).toMatchObject({ state: 'stopped' });
  });

  it('a failed turn that carried tools drops its own pending row too', async () => {
    core.askStream.mockReturnValueOnce(events([{ t: 'error', code: 'server_error' }]));
    startRun(withTools());
    await flush();
    expect(core.dropPendingTurn).toHaveBeenCalledWith('c', 0);
  });

  it('a turn without tools touches no pending row', async () => {
    core.askStream.mockImplementation(hang);
    startRun(init());
    await flush();
    stopRun(runKey('c', 0));
    await flush();
    expect(core.dropPendingTurn).not.toHaveBeenCalled();
  });
});

describe('secrets lock between the pause and Allow', () => {
  const locked = { tools: [], skipped: ['homeserver'] };

  it('keeps the card, sends nothing and adds the skipped step once', async () => {
    await wait();
    core.toolsForRequest.mockResolvedValue(locked);
    await resumeRun(withTools(), { id: 'p1', allow: true }, viewOf());
    await resumeRun(withTools(), { id: 'p1', allow: true }, viewOf());
    await flush();
    expect(core.askStream).toHaveBeenCalledTimes(1);
    const run = runsOf('c')[0];
    expect(run).toMatchObject({ state: 'waiting', pending: { id: 'p1' } });
    expect(run?.tools.filter((s) => s.state === 'skipped')).toEqual([
      { server: 'homeserver', tool: '', args: {}, state: 'skipped' },
    ]);
  });

  it('Deny still goes on, with the servers that remain', async () => {
    await wait();
    core.toolsForRequest.mockResolvedValue(locked);
    core.askStream.mockReturnValueOnce(events([{ t: 'done' }]));
    await resumeRun(withTools(), { id: 'p1', allow: false }, viewOf());
    await flush();
    expect(core.askStream.mock.calls[1]?.[0]).toMatchObject({
      approval: { id: 'p1', allow: false },
      tools: [],
    });
  });
});

describe('markChatStale', () => {
  it('tells every listener', () => {
    markChatStale('z');
    expect(stale).toEqual(['z']);
  });
});
