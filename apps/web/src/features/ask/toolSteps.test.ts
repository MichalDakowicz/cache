import { describe, expect, it } from 'vitest';
import type { ToolSource, ToolStep } from '@cache/core';
import type { Run } from './askRunStore';
import {
  argLines,
  clipArgs,
  denyPending,
  fitSteps,
  pendingOf,
  toolPatch,
  toolRows,
} from './toolSteps';

const source: ToolSource = {
  n: 2,
  kind: 'tool',
  server: 'homeserver',
  tool: 'disk_usage',
  args: { path: '/mnt/nas', depth: 2, deep: { a: 1 } },
  summary: '1.9 TB of 8 TB used',
  text: '1.9 TB used of 8 TB\n\n6.1 TB free',
};
const ok: ToolStep = {
  server: 'homeserver',
  tool: 'disk_usage',
  args: source.args,
  state: 'ok',
  summary: source.summary,
  n: 2,
};

describe('argLines', () => {
  it('writes key: value, with anything that is not a string as JSON', () => {
    expect(argLines(source.args)).toEqual(['path: /mnt/nas', 'depth: 2', 'deep: {"a":1}']);
  });
});

describe('toolRows', () => {
  it('draws a done tool as Tool server.tool · summary, unfolding to arguments then result', () => {
    const [row] = toolRows([ok], [source], null);
    expect(row).toMatchObject({
      kind: 'done',
      text: 'Tool homeserver.disk_usage · 1.9 TB of 8 TB used',
      mono: { before: 'Tool ', name: 'homeserver.disk_usage', after: ' · 1.9 TB of 8 TB used' },
      lines: ['path: /mnt/nas', 'depth: 2', 'deep: {"a":1}', '1.9 TB used of 8 TB', '6.1 TB free'],
    });
  });

  it('draws failed, unreachable and denied calls as grey miss steps', () => {
    const base = { server: 'nas', tool: 'snap', args: {} };
    const rows = toolRows(
      [
        { ...base, state: 'failed' },
        { ...base, state: 'unreachable' },
        { ...base, state: 'denied' },
      ],
      [],
      null,
    );
    expect(rows.map((r) => [r.kind, r.icon, r.text])).toEqual([
      ['miss', 'close', 'nas.snap failed'],
      ['miss', 'close', "nas.snap failed · Couldn't reach nas"],
      ['miss', 'close', 'Denied nas.snap'],
    ]);
  });

  it('puts skipped servers after the rest, the call in flight last, and no row for a pending call', () => {
    const rows = toolRows(
      [
        { server: 'github', tool: '', args: {}, state: 'skipped' },
        ok,
        { server: 'homeserver', tool: 'restart', args: {}, state: 'pending', pendingId: 'p' },
      ],
      [source],
      { server: 'homeserver', tool: 'logs' },
    );
    expect(rows.map((r) => r.text)).toEqual([
      'Tool homeserver.disk_usage · 1.9 TB of 8 TB used',
      'Skipped github · secrets are locked',
      'Calling homeserver.logs',
    ]);
    expect(rows[1]).toMatchObject({ kind: 'miss', icon: 'lock' });
    expect(rows[2]).toMatchObject({ kind: 'now' });
  });
});

describe('pending calls', () => {
  const pending: ToolStep = {
    server: 's',
    tool: 't',
    args: { a: 1 },
    state: 'pending',
    pendingId: 'p1',
  };

  it('finds the call a turn waits on, and denies it when it is never answered', () => {
    expect(pendingOf([ok, pending])).toEqual({
      id: 'p1',
      server: 's',
      tool: 't',
      args: { a: 1 },
      readOnly: false,
    });
    expect(pendingOf([{ ...pending, readOnly: true }])?.readOnly).toBe(true);
    expect(pendingOf([ok])).toBeNull();
    expect(denyPending([ok, pending])).toEqual([
      ok,
      { server: 's', tool: 't', args: { a: 1 }, state: 'denied' },
    ]);
  });
});

describe('clipArgs', () => {
  it('keeps small arguments as they are', () => {
    expect(clipArgs({ path: '/', depth: 2, deep: { a: 1 } })).toEqual({
      path: '/',
      depth: 2,
      deep: { a: 1 },
    });
  });

  it('cuts long strings and long non-strings at 200 characters with an ellipsis', () => {
    const out = clipArgs({ s: 'x'.repeat(500), o: { list: 'y'.repeat(500) } });
    expect(out.s).toBe(`${'x'.repeat(200)}…`);
    expect(typeof out.o).toBe('string');
    expect((out.o as string).length).toBe(201);
    expect((out.o as string).endsWith('…')).toBe(true);
  });

  it('keeps at most 20 keys', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, i]));
    expect(Object.keys(clipArgs(many))).toHaveLength(20);
  });
});

describe('what a tool event stores', () => {
  const run = (tools: ToolStep[] = []) => ({ tools, sources: null }) as unknown as Run;
  const big = { text: 'z'.repeat(900) };

  it('clips the arguments of a result and of a pending call, and keeps readOnly', () => {
    const result = toolPatch(run(), { t: 'toolresult', source: { ...source, args: big } });
    expect((result?.tools?.[0]?.args.text as string).length).toBe(201);
    expect((result?.sources?.[0] as ToolSource).args.text).toHaveLength(201);
    const asked = toolPatch(run(), {
      t: 'approve',
      id: 'p',
      server: 's',
      tool: 't',
      args: big,
      readOnly: true,
    });
    expect(asked?.pending).toMatchObject({ readOnly: true });
    expect(asked?.tools?.[0]).toMatchObject({ pendingId: 'p', readOnly: true });
  });

  it('stops adding steps past 16', () => {
    const full = Array.from({ length: 16 }, () => ok);
    expect(toolPatch(run(full), { t: 'denied', server: 's', tool: 't' })?.tools).toHaveLength(16);
  });

  it('strips the arguments of the oldest steps once the stored size passes 30 KB', () => {
    const steps = Array.from({ length: 8 }, () => ({ ...ok, args: { a: 'q'.repeat(1900) } }));
    const fitted = fitSteps(steps.map((s) => ({ ...s, args: { ...s.args, b: 'r'.repeat(1900) } })));
    expect(new TextEncoder().encode(JSON.stringify(fitted)).length).toBeLessThanOrEqual(30_000);
    expect(fitSteps([ok])).toEqual([ok]);
  });
});
