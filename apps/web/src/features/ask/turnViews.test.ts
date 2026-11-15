import type { Chat, Turn } from '@cache/core';
import { describe, expect, it } from 'vitest';
import type { Run } from './askRuns';
import { historyBefore, mergeTurns, nextPosition } from './turnViews';

const turn = (position: number, answer = 'a'): Turn => ({
  id: `t${position}`,
  position,
  question: `q${position}`,
  answer,
  sources: [],
  state: 'done',
  fromNotes: false,
  model: null,
  mode: 'ask',
  research: null,
  tools: null,
  local: false,
  createdAt: '',
});
const chat = (turns: Turn[]): Chat => ({
  id: 'c',
  title: 'c',
  model: null,
  contextK: null,
  think: null,
  web: false,
  tools: [],
  createdAt: '',
  updatedAt: '',
  turns,
});
const run = (position: number, answer: string): Run => ({
  key: `c:${position}`,
  chatId: 'c',
  position,
  mode: 'ask',
  question: `q${position}`,
  model: null,
  searched: 5,
  sources: null,
  research: null,
  tools: [],
  calling: null,
  pending: null,
  meaning: true,
  writing: null,
  thinking: '',
  thinkSeconds: 0,
  answer,
  state: 'running',
  keptId: null,
  savedId: null,
  local: false,
});

describe('mergeTurns', () => {
  it('lays a live run over the saved turn at its position and appends new ones', () => {
    const views = mergeTurns(chat([turn(0), turn(1)]), [run(1, 'new'), run(2, 'next')]);
    expect(views.map((v) => [v.position, v.answer, v.state])).toEqual([
      [0, 'a', 'done'],
      [1, 'new', 'running'],
      [2, 'next', 'running'],
    ]);
    expect(nextPosition(views)).toBe(3);
  });
});

describe('historyBefore', () => {
  it('keeps the 6 turns before the position and trims long answers', () => {
    const turns = Array.from({ length: 9 }, (_, i) => turn(i, 'x'.repeat(i === 2 ? 9000 : 100)));
    const history = historyBefore(mergeTurns(chat(turns), []), 8);
    expect(history).toHaveLength(6);
    expect(history[0]?.q).toBe('q2');
    expect(history[0]?.a).toHaveLength(8000);
  });

  it('counts UTF-8 bytes: 80,000 in all, the oldest turns dropped first', () => {
    const emoji = Array.from({ length: 6 }, (_, i) => turn(i, '😀'.repeat(4000)));
    expect(historyBefore(mergeTurns(chat(emoji), []), 6).map((h) => h.q)).toEqual([
      'q2',
      'q3',
      'q4',
      'q5',
    ]);
    const cjk = Array.from({ length: 6 }, (_, i) => turn(i, '日'.repeat(8000)));
    expect(historyBefore(mergeTurns(chat(cjk), []), 6)).toHaveLength(3);
    const plain = Array.from({ length: 6 }, (_, i) => turn(i, 'x'.repeat(8000)));
    expect(historyBefore(mergeTurns(chat(plain), []), 6)).toHaveLength(6);
  });

  it('skips turns without an answer', () => {
    expect(historyBefore(mergeTurns(chat([turn(0, '')]), []), 1)).toEqual([]);
  });
});

describe('research turns', () => {
  const facts = {
    queries: ['q'],
    tried: 2,
    announced: 2,
    read: 2,
    reported: true,
    hosts: ['a.com', 'b.org'],
    webOff: false,
    searchFailed: false,
  };

  it('redraws a saved research turn from its facts and keeps the mode', () => {
    const saved: Turn = { ...turn(0), mode: 'research', research: facts };
    const [view] = mergeTurns(chat([saved]), []);
    expect(view?.mode).toBe('research');
    expect(view?.research?.read).toEqual({
      tried: 2,
      total: 2,
      count: 2,
      hosts: ['a.com', 'b.org'],
    });
  });

  it('gives an Ask turn no research part', () => {
    expect(mergeTurns(chat([turn(0)]), [])[0]?.research).toBeNull();
  });

  it('lays a live research run over its saved turn', () => {
    const live: Run = {
      ...run(0, 'x'),
      mode: 'research',
      research: {
        queries: ['n'],
        webOff: false,
        searchFailed: false,
        webAway: false,
        toolsAway: false,
        reading: null,
        read: null,
      },
    };
    const [view] = mergeTurns(chat([turn(0)]), [live]);
    expect(view).toMatchObject({ mode: 'research', research: { queries: ['n'] } });
  });
});

describe('waiting turns', () => {
  const waiting = (): Turn => ({
    ...turn(0),
    state: 'waiting',
    tools: [{ server: 's', tool: 't', args: { a: 1 }, state: 'pending', pendingId: 'p1' }],
  });

  it('shows the card for a saved turn whose call still waits', () => {
    const [v] = mergeTurns(chat([waiting()]), [], new Set(['p1']));
    expect(v).toMatchObject({
      state: 'waiting',
      pending: { id: 'p1', server: 's', tool: 't', args: { a: 1 } },
    });
  });

  it('keeps showing it while the pending list is not known yet', () => {
    expect(mergeTurns(chat([waiting()]), [], null)[0]?.state).toBe('waiting');
  });

  it('reads as stopped with the call denied once the pending row is gone', () => {
    const [v] = mergeTurns(chat([waiting()]), [], new Set());
    expect(v).toMatchObject({ state: 'stopped', pending: null });
    expect(v?.tools.map((s) => s.state)).toEqual(['denied']);
  });

  it('is stopped when the saved steps have no call to wait on', () => {
    const [v] = mergeTurns(chat([{ ...turn(0), state: 'waiting' }]), [], null);
    expect(v?.state).toBe('stopped');
  });
});
