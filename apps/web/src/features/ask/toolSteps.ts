import type { AskEvent, ToolStep } from '@cache/core';
import type { Run } from './askRunStore';
import type { Step } from './askSteps';
import type { AnySource } from './sources';
import { isTool } from './sources';

/** A tool call the run is waiting on: the approval card shows it. */
export interface PendingCall {
  id: string;
  server: string;
  tool: string;
  args: Record<string, unknown>;
}

const callName = (s: { server: string; tool: string }): string => `${s.server}.${s.tool}`;

const argValue = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/** `key: value`, one line each; values that are not strings are shown as JSON. */
export const argLines = (args: Record<string, unknown>): string[] =>
  Object.entries(args).flatMap(([k, v]) => `${k}: ${argValue(v)}`.split(/\r?\n/));

const resultLines = (text: string): string[] => text.split(/\r?\n/).filter((l) => l.trim());

const named = (before: string, name: string, after: string) => ({
  text: `${before}${name}${after}`,
  mono: { before, name, after },
});

function rowOf(step: ToolStep, key: string, sources: readonly AnySource[]): Step | null {
  const name = callName(step);
  switch (step.state) {
    case 'ok': {
      const source = sources.find((s) => isTool(s) && s.n === step.n);
      const lines = [
        ...argLines(step.args),
        ...(source && isTool(source) ? resultLines(source.text) : []),
      ];
      return {
        key,
        kind: 'done',
        ...named('Tool ', name, step.summary ? ` · ${step.summary}` : ''),
        ...(lines.length && { lines }),
      };
    }
    case 'failed':
      return { key, kind: 'miss', icon: 'close', ...named('', name, ' failed') };
    case 'unreachable':
      return {
        key,
        kind: 'miss',
        icon: 'close',
        ...named('', name, ` failed · Couldn't reach ${step.server}`),
      };
    case 'denied':
      return { key, kind: 'miss', icon: 'close', ...named('Denied ', name, '') };
    case 'skipped':
      return {
        key,
        kind: 'miss',
        icon: 'lock',
        ...named('Skipped ', step.server, ' · secrets are locked'),
      };
    default:
      // pending: the approval card stands in for it
      return null;
  }
}

/** The tool lines of the steps list: skipped servers last, the call in flight at the very end. */
export function toolRows(
  steps: readonly ToolStep[],
  sources: readonly AnySource[],
  calling: { server: string; tool: string } | null,
): Step[] {
  const rows = steps.map((s, i) => ({ s, row: rowOf(s, `tool:${i}`, sources) }));
  const shown = rows.filter((r): r is { s: ToolStep; row: Step } => r.row !== null);
  const out = [
    ...shown.filter((r) => r.s.state !== 'skipped'),
    ...shown.filter((r) => r.s.state === 'skipped'),
  ].map((r) => r.row);
  if (calling) {
    out.push({
      key: 'tool-now',
      kind: 'now',
      ...named('Calling ', callName(calling), ''),
    });
  }
  return out;
}

/** A call that was never answered counts as denied. */
export const denyPending = (steps: readonly ToolStep[]): ToolStep[] =>
  steps.map((s) => {
    if (s.state !== 'pending') return s;
    return { server: s.server, tool: s.tool, args: s.args, state: 'denied' };
  });

export const pendingOf = (steps: readonly ToolStep[]): PendingCall | null => {
  const step = [...steps].reverse().find((s) => s.state === 'pending' && s.pendingId);
  return step?.pendingId
    ? { id: step.pendingId, server: step.server, tool: step.tool, args: step.args }
    : null;
};

const bySource = (a: AnySource, b: AnySource): number => a.n - b.n;

/** What a tool event changes in the run; null for events that are not about tools. */
export function toolPatch(run: Run, e: AskEvent): Partial<Run> | null {
  const step = (s: ToolStep): Partial<Run> => ({ tools: [...run.tools, s], calling: null });
  switch (e.t) {
    case 'tool':
      return { calling: { server: e.server, tool: e.tool } };
    case 'toolresult': {
      const { source } = e;
      return {
        ...step({
          server: source.server,
          tool: source.tool,
          args: source.args,
          state: 'ok',
          summary: source.summary,
          n: source.n,
        }),
        sources: [...(run.sources ?? []), source].sort(bySource),
      };
    }
    case 'toolfail':
      return step({
        server: e.server,
        tool: e.tool,
        args: {},
        state: e.reason === 'unreachable' ? 'unreachable' : 'failed',
      });
    case 'denied':
      return step({ server: e.server, tool: e.tool, args: {}, state: 'denied' });
    case 'approve':
      return {
        ...step({
          server: e.server,
          tool: e.tool,
          args: e.args,
          state: 'pending',
          pendingId: e.id,
        }),
        pending: { id: e.id, server: e.server, tool: e.tool, args: e.args },
      };
    default:
      return null;
  }
}
