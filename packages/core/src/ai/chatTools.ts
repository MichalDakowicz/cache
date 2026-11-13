import { getClient } from '../auth';
import { check } from '../request';
import type { AnySource, PendingCall, ToolStep, ToolStepState } from './types';

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** A tool result from the database; it is only ever drawn as text. */
export function toolSource(r: Record<string, unknown>): AnySource | null {
  const { n, server, tool, args, summary, text } = r;
  if (typeof n !== 'number' || typeof server !== 'string' || typeof tool !== 'string') return null;
  if (typeof summary !== 'string' || typeof text !== 'string' || !isRecord(args)) return null;
  return { n, kind: 'tool', server, tool, args, summary, text };
}

const TOOL_STATES: readonly ToolStepState[] = [
  'ok',
  'failed',
  'unreachable',
  'denied',
  'skipped',
  'pending',
];

/** The stored tool steps; a step that is not what was saved is dropped, the rest stay in order. */
export function toTools(value: unknown): ToolStep[] | null {
  if (!Array.isArray(value)) return null;
  const out: ToolStep[] = [];
  for (const r of value) {
    if (!isRecord(r)) continue;
    const { server, tool, args, state, summary, n, pendingId, readOnly } = r;
    if (typeof server !== 'string' || typeof tool !== 'string' || !isRecord(args)) continue;
    if (!TOOL_STATES.includes(state as ToolStepState)) continue;
    out.push({
      server,
      tool,
      args,
      state: state as ToolStepState,
      ...(typeof summary === 'string' && { summary }),
      ...(typeof n === 'number' && { n }),
      ...(typeof pendingId === 'string' && { pendingId }),
      ...(typeof readOnly === 'boolean' && { readOnly }),
    });
  }
  return out.length ? out : null;
}

/** The chats with a tool call waiting for an OK: one query, and no answer counts as none. */
export async function waitingChats(): Promise<Set<string>> {
  try {
    const rows = check(await getClient().from('ai_tool_pending').select('chat_id')) as unknown;
    const ids = Array.isArray(rows) ? rows.map((r) => (r as { chat_id?: unknown }).chat_id) : [];
    return new Set(ids.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

export async function listPending(chatId: string): Promise<PendingCall[]> {
  const rows = check(
    await getClient()
      .from('ai_tool_pending')
      .select('id, position, server, tool, arguments')
      .eq('chat_id', chatId),
  ) as { id: string; position: number; server: string; tool: string; arguments: unknown }[];
  return rows.map((r) => ({
    id: r.id,
    position: r.position,
    server: r.server,
    tool: r.tool,
    args: isRecord(r.arguments) ? r.arguments : {},
  }));
}

/**
 * Drops the call this turn waits on, and only that one. True when a row was deleted: false means
 * it was already answered or dropped somewhere else, and the turn as saved there wins.
 */
export async function dropPendingTurn(chatId: string, position: number): Promise<boolean> {
  const rows = check(
    await getClient()
      .from('ai_tool_pending')
      .delete()
      .eq('chat_id', chatId)
      .eq('position', position)
      .select('id'),
  ) as unknown;
  return Array.isArray(rows) && rows.length > 0;
}
