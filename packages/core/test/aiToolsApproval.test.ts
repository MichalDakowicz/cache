import { describe, expect, it } from 'vitest';
import type { Message } from '../../../supabase/functions/ai/prompt';
import {
  MAX_CALLS,
  resumeLoop,
  runLoop,
  type LoopState,
} from '../../../supabase/functions/ai/toolLoop';
import { harness, kinds, names, tools, type Round } from './aiToolsFakes';

describe('a call that needs approval', () => {
  const asking = (): Round[] => [
    { tokens: ['I will write. '], calls: [{ name: 'home__write', args: { text: 'hi' } }] },
    { tokens: ['Written.'] },
  ];

  it('saves the call and the run, sends approve and ends without done', async () => {
    const h = harness(asking());
    expect(await runLoop(h.io, h.state(), tools, h.send, h.signal)).toBe('paused');
    expect(h.called).toEqual([]);
    expect(h.events).toEqual([
      { t: 'token', d: 'I will write. ' },
      {
        t: 'approve',
        id: 'p1',
        server: 'home',
        tool: 'write',
        args: { text: 'hi' },
        readOnly: false,
      },
    ]);
    const row = h.rows.get('p1')!;
    expect(row).toMatchObject({
      serverId: 'srv-1',
      server: 'home',
      tool: 'write',
      args: { text: 'hi' },
    });
    const state = row.state as LoopState;
    expect(state).toMatchObject({
      model: 'fake',
      contextK: 8,
      used: 0,
      nextN: 3,
      current: { fn: 'home__write' },
      rest: [],
    });
    expect(names(state.messages)).toEqual(['system', 'user', 'assistant']);
    expect(JSON.stringify(row)).not.toMatch(/token|bearer/i);
  });

  it('asks for a tool that is read-only too when the owner set it to Ask first', async () => {
    const h = harness([{ calls: [{ name: 'home__forced', args: {} }] }]);
    expect(await runLoop(h.io, h.state(), tools, h.send, h.signal)).toBe('paused');
    expect(h.events).toEqual([
      { t: 'approve', id: 'p1', server: 'home', tool: 'forced', args: {}, readOnly: true },
    ]);
  });

  it("runs a write the owner set to Don't ask", async () => {
    const h = harness([{ calls: [{ name: 'home__lamp', args: {} }] }, { tokens: ['x'] }]);
    expect(await runLoop(h.io, h.state(), tools, h.send, h.signal)).toBe('done');
    expect(h.called).toEqual([{ tool: 'lamp', args: {} }]);
  });

  it('runs the stored call on allow, then writes: tool, toolresult, tokens, done', async () => {
    const h = harness(asking());
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    h.events.length = 0;

    expect(await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal)).toBe('done');
    expect(h.events).toEqual([
      { t: 'writing', model: 'fake' },
      { t: 'tool', server: 'home', tool: 'write' },
      {
        t: 'toolresult',
        source: {
          n: 3,
          kind: 'tool',
          server: 'home',
          tool: 'write',
          args: { text: 'hi' },
          summary: 'result text',
          text: 'result text',
        },
      },
      { t: 'token', d: '\n\n' },
      { t: 'token', d: 'Written.' },
      { t: 'done' },
    ]);
    expect(h.called).toEqual([{ tool: 'write', args: { text: 'hi' } }]);
    expect(h.rows.size).toBe(0);
    const msgs = h.bodies[1]!.messages as Message[];
    expect(names(msgs)).toEqual(['system', 'user', 'assistant', 'tool:home__write']);
  });

  it('runs what was saved, whatever the row says now is what the request never overrides', async () => {
    const h = harness(asking());
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    expect(await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal)).toBe('done');
    expect(h.called).toEqual([{ tool: 'write', args: { text: 'hi' } }]);
  });

  it('tells the model on deny, runs nothing and goes on: denied, tokens, done', async () => {
    const h = harness(asking());
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    h.events.length = 0;

    expect(await resumeLoop(h.io, 'p1', false, tools, h.send, h.signal)).toBe('done');
    expect(h.events).toEqual([
      { t: 'writing', model: 'fake' },
      { t: 'denied', server: 'home', tool: 'write' },
      { t: 'token', d: '\n\n' },
      { t: 'token', d: 'Written.' },
      { t: 'done' },
    ]);
    expect(h.called).toEqual([]);
    expect((h.bodies[1]!.messages as Message[])[3]).toMatchObject({
      role: 'tool',
      content: 'The owner denied running this tool.',
    });
  });

  it('finds nothing for an id that is gone, was used or never existed', async () => {
    const h = harness(asking());
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    expect(await resumeLoop(h.io, 'nope', true, tools, h.send, h.signal)).toBe('not_found');
    expect(await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal)).toBe('done');
    expect(await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal)).toBe('not_found');
    expect(h.called).toHaveLength(1);
    expect(await resumeLoop(h.io, 'p1', false, tools, h.send, h.signal)).toBe('not_found');
  });

  it('refuses a saved state that is not one', async () => {
    const h = harness([]);
    h.rows.set('x', {
      serverId: 's',
      server: 'home',
      tool: 'write',
      args: {},
      state: { hello: 'world' },
    });
    expect(await resumeLoop(h.io, 'x', true, tools, h.send, h.signal)).toBe('not_found');
    expect(h.called).toEqual([]);
  });

  it('runs the calls after it in the same batch, and pauses again at the next one that asks', async () => {
    const h = harness([
      {
        calls: [
          { name: 'home__read', args: { a: 1 } },
          { name: 'home__write', args: { b: 2 } },
          { name: 'home__read', args: { c: 3 } },
          { name: 'home__write', args: { d: 4 } },
        ],
      },
      { tokens: ['all done'] },
    ]);
    expect(await runLoop(h.io, h.state(), tools, h.send, h.signal)).toBe('paused');
    expect(h.called).toEqual([{ tool: 'read', args: { a: 1 } }]);
    expect(kinds(h.events)).toEqual(['tool', 'toolresult', 'approve']);

    h.events.length = 0;
    expect(await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal)).toBe('paused');
    expect(h.called.map((c) => c.tool)).toEqual(['read', 'write', 'read']);
    expect(kinds(h.events)).toEqual([
      'writing',
      'tool',
      'toolresult',
      'tool',
      'toolresult',
      'approve',
    ]);
    const second = h.rows.get('p2')!;
    expect(second.args).toEqual({ d: 4 });
    expect((second.state as LoopState).used).toBe(3);
    expect((second.state as LoopState).nextN).toBe(6);

    h.events.length = 0;
    expect(await resumeLoop(h.io, 'p2', false, tools, h.send, h.signal)).toBe('done');
    expect(kinds(h.events)).toEqual(['writing', 'denied', 'token', 'done']);
    const last = h.bodies[1]!.messages as Message[];
    expect(names(last)).toEqual([
      'system',
      'user',
      'assistant',
      'tool:home__read',
      'tool:home__write',
      'tool:home__read',
      'tool:home__write',
    ]);
  });

  it('keeps counting calls across a pause: the cap holds over the whole answer', async () => {
    const h = harness([{ tokens: ['x'] }]);
    const s = h.state({
      used: MAX_CALLS,
      current: {
        fn: 'home__write',
        serverId: 'srv-1',
        server: 'home',
        tool: 'write',
        args: {},
        auto: false,
        readOnly: false,
        known: true,
      },
    });
    h.rows.set('p9', { serverId: 'srv-1', server: 'home', tool: 'write', args: {}, state: s });
    expect(await resumeLoop(h.io, 'p9', false, tools, h.send, h.signal)).toBe('done');
    expect(h.bodies[0]).not.toHaveProperty('tools');
  });
});
