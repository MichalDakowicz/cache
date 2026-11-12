// The tool loop of Ask and Research's write-up: the model asks for tools, the calls run (or wait for
// the owner's approval) and the answers go back until it writes. Everything it touches outside is
// passed in (`LoopIO`), so this file has no runtime imports and vitest can load it as it is.
import type { ChatLine } from './chatLine.ts';
import type { Outcome } from './mcpClient.ts';
import type { Message } from './prompt.ts';
import type { Offered, OllamaTool } from './toolNames.ts';

export const MAX_CALLS = 8;
export const MAX_ARGS = 16 * 1024;
// What may wait in ai_tool_pending.state (the column allows 512 KB, compressed).
const MAX_STATE = 450_000;

export type Think = boolean | 'low' | 'high' | null;
export type Call = {
  fn: string;
  serverId: string;
  server: string;
  tool: string;
  args: unknown;
  auto: boolean;
  readOnly: boolean;
  known: boolean;
};
/** Everything the loop needs to go on after a pause; never a token. */
export type LoopState = {
  mode: 'ask' | 'research';
  model: string;
  contextK: number;
  think: Think;
  messages: Message[];
  used: number;
  nextN: number;
  current: Call | null;
  rest: Call[];
};
export type PendingRow = { serverId: string; server: string; tool: string; args: unknown; state: unknown };
export type PendingStore = {
  /** Replaces any approval waiting in the chat; returns the new row's id. */
  save(row: PendingRow): Promise<string>;
  /** Deletes and returns the row in one step, so a decision cannot be replayed; null when it is gone. */
  consume(id: string): Promise<PendingRow | null>;
};
export type LoopIO = {
  chat(body: Record<string, unknown>, signal: AbortSignal): Promise<ReadableStream<Uint8Array>>;
  lines(body: ReadableStream<Uint8Array>): AsyncIterable<string>;
  parse(line: string): ChatLine | null;
  escape(s: string): string;
  summary(text: string): string;
  fail(code: 'model_missing' | 'server_error'): Error;
  call(serverId: string, tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<Outcome>;
  store: PendingStore;
  keepAlive: string;
};
export type Send = (event: Record<string, unknown>) => void;
export type Tools = { offered: Offered[]; defs: OllamaTool[] };
export type Ended = 'done' | 'paused';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const validArgs = (a: unknown): a is Record<string, unknown> =>
  isRecord(a) && JSON.stringify(a).length <= MAX_ARGS;
const attr = (io: LoopIO, s: string) => io.escape(s).replace(/"/g, '&quot;').replace(/\s+/g, ' ');

/** The result as the model sees it: quoted data, like the notes and pages. */
const block = (io: LoopIO, c: Call, text: string, n: number | null): string =>
  `<source ${n === null ? 'error="true" ' : `n="${n}" `}kind="tool" name="${attr(io, `${c.server}.${c.tool}`)}">\n${io.escape(text)}\n</source>`;

const toolMessage = (c: Call, content: string): Message => ({ role: 'tool', tool_name: c.fn, content });

/** One /api/chat call: forwards thinking and tokens, collects the tool calls, ends at `done`. */
async function round(
  io: LoopIO,
  s: LoopState,
  defs: OllamaTool[] | undefined,
  send: Send,
  signal: AbortSignal,
): Promise<{ text: string; calls: { name: string; args: unknown }[] }> {
  const body = await io.chat(
    {
      model: s.model,
      messages: s.messages,
      stream: true,
      keep_alive: io.keepAlive,
      options: { num_ctx: s.contextK * 1024 },
      ...(s.think === null ? {} : { think: s.think }),
      ...(defs ? { tools: defs } : {}),
    },
    signal,
  );
  let text = '';
  const calls: { name: string; args: unknown }[] = [];
  for await (const raw of io.lines(body)) {
    const line = io.parse(raw);
    if (!line) continue;
    if (line.error !== undefined) throw io.fail(/not found/i.test(line.error) ? 'model_missing' : 'server_error');
    if (line.think !== undefined && s.think !== false && s.think !== null) send({ t: 'think', d: line.think });
    if (line.token !== undefined) {
      text += line.token;
      send({ t: 'token', d: line.token });
    }
    if (line.toolCalls) calls.push(...line.toolCalls);
    if (line.done) return { text, calls };
  }
  throw io.fail('server_error');
}

/** Runs one call (the owner approved it or it needs no approval) and tells the model what came of it. */
async function exec(io: LoopIO, s: LoopState, c: Call, send: Send, signal: AbortSignal): Promise<void> {
  s.used += 1;
  if (!c.known) {
    s.messages.push(toolMessage(c, 'There is no such tool.'));
    return;
  }
  send({ t: 'tool', server: c.server, tool: c.tool });
  if (!validArgs(c.args)) {
    send({ t: 'toolfail', server: c.server, tool: c.tool, reason: 'failed' });
    s.messages.push(toolMessage(c, block(io, c, 'The arguments were not a JSON object of a sensible size.', null)));
    return;
  }
  const out = await io.call(c.serverId, c.tool, c.args, signal);
  if (!out.ok) {
    send({ t: 'toolfail', server: c.server, tool: c.tool, reason: out.reason });
    s.messages.push(toolMessage(c, block(io, c, out.text || 'The tool failed.', null)));
    return;
  }
  const n = s.nextN++;
  send({
    t: 'toolresult',
    source: { n, kind: 'tool', server: c.server, tool: c.tool, args: c.args, summary: io.summary(out.text), text: out.text },
  });
  s.messages.push(toolMessage(c, block(io, c, out.text, n)));
}

/** Handles the rest of a batch in order; a call that needs approval saves the run and stops here. */
async function drain(io: LoopIO, s: LoopState, send: Send, signal: AbortSignal): Promise<Ended | 'ok'> {
  while (s.rest.length > 0) {
    const c = s.rest.shift()!;
    if (s.used >= MAX_CALLS) {
      s.messages.push(toolMessage(c, 'The limit of tool calls for this answer was reached.'));
      continue;
    }
    if (!c.known || c.auto || !validArgs(c.args)) {
      await exec(io, s, c, send, signal);
      continue;
    }
    const state: LoopState = { ...s, current: c };
    if (JSON.stringify(state).length > MAX_STATE) {
      send({ t: 'tool', server: c.server, tool: c.tool });
      send({ t: 'toolfail', server: c.server, tool: c.tool, reason: 'failed' });
      s.used += 1;
      s.messages.push(toolMessage(c, block(io, c, 'This call could not wait for approval.', null)));
      continue;
    }
    const id = await io.store.save({ serverId: c.serverId, server: c.server, tool: c.tool, args: c.args, state });
    send({ t: 'approve', id, server: c.server, tool: c.tool, args: c.args, readOnly: c.readOnly });
    return 'paused';
  }
  return 'ok';
}

const resolve = (tools: Tools, call: { name: string; args: unknown }): Call => {
  const o = tools.offered.find((x) => x.fn === call.name);
  return {
    fn: call.name,
    serverId: o?.serverId ?? '',
    server: o?.server ?? '',
    tool: o?.tool ?? call.name,
    args: call.args,
    auto: o?.auto ?? false,
    readOnly: o?.readOnly ?? false,
    known: o !== undefined,
  };
};

/** Asks, runs what the model calls and asks again until it writes its answer or a call waits. */
export async function runLoop(
  io: LoopIO,
  s: LoopState,
  tools: Tools,
  send: Send,
  signal: AbortSignal,
): Promise<Ended> {
  for (;;) {
    const offer = s.used < MAX_CALLS && tools.defs.length > 0 ? tools.defs : undefined;
    const r = await round(io, s, offer, send, signal);
    if (!offer || r.calls.length === 0) {
      send({ t: 'done' });
      return 'done';
    }
    s.messages.push({
      role: 'assistant',
      content: r.text,
      tool_calls: r.calls.map((c) => ({ function: { name: c.name, arguments: c.args } })),
    });
    s.rest = r.calls.map((c) => resolve(tools, c));
    if ((await drain(io, s, send, signal)) === 'paused') return 'paused';
  }
}

const isCall = (v: unknown): v is Call => isRecord(v) && typeof v.fn === 'string';
const isState = (v: unknown): v is LoopState =>
  isRecord(v) &&
  typeof v.model === 'string' &&
  typeof v.contextK === 'number' &&
  Array.isArray(v.messages) &&
  Array.isArray(v.rest) &&
  v.rest.every(isCall) &&
  isCall(v.current);

/**
 * Goes on after the owner's decision. The call that runs is the one that was saved (the row's
 * server, tool and arguments), never anything from the request; a decision that finds no saved call
 * (already used, or denied by a follow-up) is `not_found`.
 */
export async function resumeLoop(
  io: LoopIO,
  id: string,
  allow: boolean,
  tools: Tools,
  send: Send,
  signal: AbortSignal,
): Promise<Ended | 'not_found'> {
  const row = await io.store.consume(id);
  if (!row || !isState(row.state)) return 'not_found';
  const s = row.state;
  const stored: Call = {
    ...s.current!,
    serverId: row.serverId,
    server: row.server,
    tool: row.tool,
    args: row.args,
    known: true,
  };
  send({ t: 'writing', model: s.model });
  if (allow) {
    await exec(io, s, stored, send, signal);
  } else {
    s.used += 1;
    send({ t: 'denied', server: stored.server, tool: stored.tool });
    s.messages.push(toolMessage(stored, 'The owner denied running this tool.'));
  }
  if ((await drain(io, s, send, signal)) === 'paused') return 'paused';
  return runLoop(io, { ...s, rest: [] }, tools, send, signal);
}
