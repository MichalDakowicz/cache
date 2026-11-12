import { describe, expect, it } from 'vitest';
import type { ToolSource, ToolStep } from '@cache/core';
import { argLines, denyPending, pendingOf, toolRows } from './toolSteps';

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
    expect(pendingOf([ok, pending])).toEqual({ id: 'p1', server: 's', tool: 't', args: { a: 1 } });
    expect(pendingOf([ok])).toBeNull();
    expect(denyPending([ok, pending])).toEqual([
      ok,
      { server: 's', tool: 't', args: { a: 1 }, state: 'denied' },
    ]);
  });
});
