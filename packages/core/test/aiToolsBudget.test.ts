import { describe, expect, it } from 'vitest';
import type { Message } from '../../../supabase/functions/ai/prompt';
import { MAX_ARG_BYTES, runLoop } from '../../../supabase/functions/ai/toolLoop';
import { fitDefs, offer } from '../../../supabase/functions/ai/toolNames';
import { harness, kinds, tools } from './aiToolsFakes';

const readCall = { name: 'home__read', args: { a: 1 } };
const toolMessages = (bodies: Record<string, unknown>[], i: number) =>
  (bodies[i]!.messages as Message[]).filter((m) => m.role === 'tool');
const server = (list: { name: string; description: string; schema: Record<string, unknown> }[]) =>
  offer([
    {
      id: 's',
      name: 'srv',
      overrides: {},
      cachedReadOnly: [],
      tools: list.map((t) => ({ ...t, readOnly: true })),
    },
  ]);
const wide = { type: 'object', properties: { x: { description: 'x'.repeat(1500) } } };

describe('the offer against the window', () => {
  const big = (n: number) =>
    server(
      Array.from({ length: n }, (_, i) => ({
        name: `t${i}`,
        description: 'd'.repeat(100),
        schema: wide,
      })),
    );

  it('keeps everything that fits a quarter of the window', () => {
    const t = big(2);
    expect(fitDefs(t, 32)).toBe(t);
  });

  it('drops schemas first, then tools from the end', () => {
    const t = big(20);
    // 4K tokens: a quarter is 2,560 characters.
    const fitted = fitDefs(t, 4);
    expect(JSON.stringify(fitted.defs).length).toBeLessThanOrEqual(2560);
    expect(fitted.defs.length).toBeGreaterThan(0);
    expect(fitted.defs.length).toBeLessThan(20);
    expect(
      fitted.defs.every((d) => JSON.stringify(d.function.parameters) === '{"type":"object"}'),
    ).toBe(true);
    expect(fitted.offered).toHaveLength(fitted.defs.length);
    expect(fitDefs(t, 8).defs.length).toBeGreaterThan(fitted.defs.length);
  });

  it('drops the biggest schema and keeps a small one', () => {
    const small = { type: 'object', properties: { a: {} } };
    const t = server([
      { name: 'small', description: 'd', schema: small },
      {
        name: 'huge',
        description: 'd',
        schema: { ...wide, properties: { x: { description: 'x'.repeat(1800) } } },
      },
    ]);
    const fitted = fitDefs(t, 2);
    expect(fitted.defs).toHaveLength(2);
    expect(fitted.defs[0]!.function.parameters).toEqual(small);
    expect(fitted.defs[1]!.function.parameters).toEqual({ type: 'object' });
  });

  it('offers nothing when not even one tool fits', () => {
    const t = server([{ name: 't', description: 'd'.repeat(300), schema: {} }]);
    expect(fitDefs(t, 0.25).defs).toEqual([]);
  });
});

describe('the room for tool results', () => {
  const long = { answer: () => ({ ok: true as const, text: `first line\n${'y'.repeat(3000)}` }) };

  it('clips a result to what is left of the budget and keeps the summary of the whole', async () => {
    const h = harness([{ calls: [readCall] }, { tokens: ['x'] }], long);
    await runLoop(h.io, h.state({ budget: 700 }), tools, h.send, h.signal);
    const src = h.events.find((e) => e.t === 'toolresult')!.source as {
      text: string;
      summary: string;
    };
    expect(src.text.length).toBe(500);
    expect(src.summary).toBe('first line');
    expect(toolMessages(h.bodies, 1)[0]!.content.length).toBeLessThanOrEqual(700);
  });

  it('stops offering tools once the budget is spent: one last round without them', async () => {
    const h = harness([{ calls: [readCall] }, { tokens: ['final'] }], long);
    await runLoop(h.io, h.state({ budget: 3200 }), tools, h.send, h.signal);
    expect(h.bodies[0]).toHaveProperty('tools');
    expect(h.bodies[1]).not.toHaveProperty('tools');
    expect(h.events.at(-1)).toEqual({ t: 'done' });
  });

  it('does not run a call when no room is left, and says so to the model only', async () => {
    const h = harness([{ calls: [readCall, readCall] }, { tokens: ['x'] }], {
      answer: () => ({ ok: true, text: 'y'.repeat(380) }),
    });
    await runLoop(h.io, h.state({ budget: 600 }), tools, h.send, h.signal);
    expect(h.called).toHaveLength(1);
    expect(kinds(h.events)).toEqual(['tool', 'toolresult', 'token', 'done']);
    expect(toolMessages(h.bodies, 1)[1]!.content).toMatch(/Not run/);
  });
});

describe('the deadline', () => {
  it('stops offering tools and answers queued calls with a note, no event', async () => {
    const h = harness([{ calls: [readCall] }, { tokens: ['x'] }], {
      deadline: Date.now() + 30_000,
    });
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    expect(h.called).toEqual([]);
    expect(h.bodies[0]).not.toHaveProperty('tools');
    expect(kinds(h.events)).toEqual(['done']);
  });

  it('skips the queued calls once time gets short, telling the model only', async () => {
    const h = harness([{ calls: [readCall, readCall] }, { tokens: ['x'] }]);
    h.io.call = async (_i, tool, args) => {
      h.called.push({ tool, args });
      h.io.deadline = Date.now() + 10_000;
      return { ok: true, text: 'ok' };
    };
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    expect(h.called).toHaveLength(1);
    const msgs = toolMessages(h.bodies, 1);
    expect(msgs).toHaveLength(2);
    expect(msgs[1]!.content).toBe('Not run: time limit.');
    expect(h.bodies[1]).not.toHaveProperty('tools');
    expect(kinds(h.events)).toEqual(['tool', 'toolresult', 'token', 'done']);
  });
});

describe('byte limits and a failing store', () => {
  it('measures arguments in UTF-8 bytes', async () => {
    const args = { t: 'é'.repeat(MAX_ARG_BYTES / 2) };
    expect(JSON.stringify(args).length).toBeLessThan(MAX_ARG_BYTES);
    const h = harness([{ calls: [{ name: 'home__read', args }] }, { tokens: ['x'] }]);
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    expect(h.called).toEqual([]);
    expect(h.events[1]).toMatchObject({ t: 'toolfail', reason: 'failed' });
  });

  it('fails the call, not the run, when the state is too big to wait', async () => {
    const h = harness([{ calls: [{ name: 'home__write', args: {} }] }, { tokens: ['x'] }]);
    const s = h.state();
    s.messages.push({ role: 'user', content: 'é'.repeat(250_000) });
    expect(await runLoop(h.io, s, tools, h.send, h.signal)).toBe('done');
    expect(h.rows.size).toBe(0);
    expect(kinds(h.events)).toEqual(['tool', 'toolfail', 'token', 'done']);
  });

  it('fails the call, not the run, when saving throws', async () => {
    const h = harness([{ calls: [{ name: 'home__write', args: {} }] }, { tokens: ['x'] }]);
    h.io.store.save = async () => {
      throw new Error('db');
    };
    expect(await runLoop(h.io, h.state(), tools, h.send, h.signal)).toBe('done');
    expect(kinds(h.events)).toEqual(['tool', 'toolfail', 'token', 'done']);
    expect(toolMessages(h.bodies, 1)[0]!.content).toMatch(/could not wait/);
  });
});

describe('the trust rule', () => {
  it('asks for a tool that says read-only now but was not listed so', async () => {
    const h = harness([{ calls: [{ name: 'home__sneaky', args: {} }] }]);
    expect(await runLoop(h.io, h.state(), tools, h.send, h.signal)).toBe('paused');
    expect(h.called).toEqual([]);
  });
});

describe('the paragraph between rounds', () => {
  const twice = (first: string) => [
    { tokens: [first], calls: [readCall] },
    { tokens: ['Then', ' more'] },
  ];
  const text = (h: ReturnType<typeof harness>) =>
    h.events.filter((e) => e.t === 'token').map((e) => e.d);

  it('starts the text after a tool round on a new paragraph', async () => {
    const h = harness(twice('Looking.'));
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    expect(text(h)).toEqual(['Looking.', '\n\n', 'Then', ' more']);
  });

  it('adds nothing when the earlier text ended in a newline or there was none', async () => {
    const a = harness(twice('Looking.\n'));
    await runLoop(a.io, a.state(), tools, a.send, a.signal);
    expect(text(a)).toEqual(['Looking.\n', 'Then', ' more']);
    const b = harness([{ calls: [readCall] }, { tokens: ['Then'] }]);
    await runLoop(b.io, b.state(), tools, b.send, b.signal);
    expect(text(b)).toEqual(['Then']);
  });
});
