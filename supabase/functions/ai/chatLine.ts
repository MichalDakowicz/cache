// Ollama's NDJSON lines for /api/chat and /api/pull. No Deno APIs, so vitest can import it.
import type { Classified } from './lib.ts';

export type ToolCallLine = { name: string; args: unknown };
export type ChatLine = {
  error?: string;
  think?: string;
  token?: string;
  toolCalls?: ToolCallLine[];
  done: boolean;
};
export type PullLine = {
  error?: string;
  success?: boolean;
  digest?: string;
  total?: number;
  completed?: number;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(line: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(line);
    return isRecord(v) ? v : null;
  } catch {
    return null;
  }
}

const parseArgs = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

/** The calls in a message's tool_calls; the arguments are an object (or null for text that is not JSON). */
function toolCalls(m: Record<string, unknown>): ToolCallLine[] {
  if (!Array.isArray(m.tool_calls)) return [];
  const out: ToolCallLine[] = [];
  for (const c of m.tool_calls) {
    const f = isRecord(c) && isRecord(c.function) ? c.function : null;
    if (!f || typeof f.name !== 'string' || f.name === '') continue;
    out.push({
      name: f.name,
      args: typeof f.arguments === 'string' ? parseArgs(f.arguments) : (f.arguments ?? {}),
    });
  }
  return out;
}

/** One /api/chat line; null when it is not an object. */
export function parseChatLine(line: string): ChatLine | null {
  const v = parse(line);
  if (!v) return null;
  if (typeof v.error === 'string') return { error: v.error, done: true };
  const m = isRecord(v.message) ? v.message : {};
  const calls = toolCalls(m);
  return {
    ...(typeof m.thinking === 'string' && m.thinking !== '' ? { think: m.thinking } : {}),
    ...(typeof m.content === 'string' && m.content !== '' ? { token: m.content } : {}),
    ...(calls.length > 0 ? { toolCalls: calls } : {}),
    done: v.done === true,
  };
}

/** The `think` option for a model: levels only where Ollama takes them (gpt-oss), else a boolean. */
export function thinkOption(
  think: 'off' | 'low' | 'high',
  model: string,
  canThink: boolean,
): boolean | 'low' | 'high' | undefined {
  if (!canThink) return undefined;
  if (think === 'off') return false;
  return model.startsWith('gpt-oss') ? think : true;
}

const num = (n: unknown): number | undefined =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;

/** One /api/pull line; null when it is not an object. */
export function parsePullLine(line: string): PullLine | null {
  const v = parse(line);
  if (!v) return null;
  const total = num(v.total);
  const completed = num(v.completed);
  return {
    ...(typeof v.error === 'string' ? { error: v.error } : {}),
    ...(v.status === 'success' ? { success: true } : {}),
    ...(typeof v.digest === 'string' ? { digest: v.digest } : {}),
    ...(total !== undefined ? { total } : {}),
    ...(completed !== undefined ? { completed } : {}),
  };
}

export const isNotFound = (error: string): boolean => /file does not exist|not found/i.test(error);

/** Pull progress over all layers seen so far, as a whole percent that never goes down. */
export class PullProgress {
  private layers = new Map<string, { total: number; completed: number }>();
  private last = 0;

  /** Stays below 100: only the `success` line ends a pull. */
  update(line: PullLine): number {
    if (line.digest && line.total) {
      const completed = Math.min(line.completed ?? 0, line.total);
      this.layers.set(line.digest, { total: line.total, completed });
    }
    let total = 0;
    let completed = 0;
    for (const l of this.layers.values()) {
      total += l.total;
      completed += l.completed;
    }
    const pct = total > 0 ? Math.min(99, Math.floor((completed / total) * 100)) : 0;
    this.last = Math.max(this.last, pct);
    return this.last;
  }
}

export type ChatModelInfo = {
  name: string;
  sizeBytes: number;
  contextLength: number | null;
  thinking: boolean;
  tools: boolean;
};

/** A chat model (never an embedder) with whether it can think and use tools; null for anything else. */
export function chatInfo(c: Classified, show: unknown): ChatModelInfo | null {
  if (c?.type !== 'chat') return null;
  const caps = (show as { capabilities: unknown[] }).capabilities;
  return {
    name: c.model.name,
    sizeBytes: c.model.sizeBytes,
    contextLength: c.model.contextLength > 0 ? c.model.contextLength : null,
    thinking: caps.includes('thinking'),
    tools: caps.includes('tools'),
  };
}
