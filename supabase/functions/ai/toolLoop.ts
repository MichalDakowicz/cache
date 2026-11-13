// The tool loop of Ask and Research's write-up: the model asks for tools, the calls run (or wait for
// the owner's approval) and the answers go back until it writes. Everything it touches outside is
// passed in (`LoopIO`), so this file has no runtime imports and vitest can load it as it is.
import type { Call, Ended, LoopIO, LoopState, Send, Tools } from './toolTypes.ts';
import type { Message } from './prompt.ts';
import type { OllamaTool } from './toolNames.ts';

export type { Call, Ended, LoopIO, LoopState, PendingRow, PendingStore, Send, Think, Tools } from './toolTypes.ts';

export const MAX_CALLS = 8;
// The column holds 16 KB of jsonb and 512 KB of state (compressed); measured in UTF-8 bytes of the
// JSON with a margin, since jsonb can be a little bigger than its text.
export const MAX_ARG_BYTES = 14_500;
export const MAX_STATE = 470_000;
export const RESULT_CHARS = 4000;
// What a result's <source …> wrapper takes besides its text.
const WRAPPER = 200;
// Less than this left of the request and no new tool is started: the answer needs the time.
export const HURRY_MS = 60_000;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
const validArgs = (a: unknown): a is Record<string, unknown> => isRecord(a) && bytes(a) <= MAX_ARG_BYTES;
const attr = (io: LoopIO, s: string) => io.escape(s).replace(/"/g, '&quot;').replace(/\s+/g, ' ');
const hurry = (io: LoopIO) => io.deadline - Date.now() < HURRY_MS;

/** The first n characters, never ending in half of a surrogate pair. */
const clip = (s: string, n: number): string => {
  const t = s.slice(0, Math.max(0, n));
  const last = t.charCodeAt(t.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? t.slice(0, -1) : t;
};
/** The start of `text` that takes at most `room` characters once escaped. */
function fitText(io: LoopIO, text: string, room: number): string {
  let t = clip(text, room);
  for (let n = io.escape(t).length; t.length > 0 && n > room; n = io.escape(t).length) {
    t = clip(t, Math.min(t.length - 1, Math.floor((t.length * room) / n)));
  }
  return t;
}

/** The result as the model sees it: quoted data, like the notes and pages. */
const block = (io: LoopIO, c: Call, text: string, n: number | null): string =>
  `<source ${n === null ? 'error="true" ' : `n="${n}" `}kind="tool" name="${attr(io, `${c.server}.${c.tool}`)}">\n${io.escape(text)}\n</source>`;

/** Tells the model what came of a call; what it says uses up the window. */
const tell = (s: LoopState, c: Call, content: string): void => {
  s.messages.push({ role: 'tool', tool_name: c.fn, content });
  s.budget -= content.length;
};

/** What the model said before it asked for tools in the last round (this run's or a paused one's). */
function lastPreamble(messages: Message[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role === 'assistant' && m.tool_calls) return m.content;
  }
  return '';
}

/** One /api/chat call: forwards thinking and tokens, collects the tool calls, ends at `done`. */
async function round(
  io: LoopIO,
  s: LoopState,
  defs: OllamaTool[] | undefined,
  send: Send,
  signal: AbortSignal,
  before: string,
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
      // The text after a tool round starts a new paragraph.
      if (text === '' && before !== '' && !before.endsWith('\n')) send({ t: 'token', d: '\n\n' });
      text += line.token;
      send({ t: 'token', d: line.token });
    }
    if (line.toolCalls) calls.push(...line.toolCalls);
    if (line.done) return { text, calls };
  }
  throw io.fail('server_error');
}

/** A call that did not run: its step fails and the model is told why. */
function failCall(io: LoopIO, s: LoopState, c: Call, send: Send, why: string): void {
  send({ t: 'tool', server: c.server, tool: c.tool });
  send({ t: 'toolfail', server: c.server, tool: c.tool, reason: 'failed' });
  tell(s, c, block(io, c, why, null));
}

/** Runs one call (the owner approved it or it needs no approval) and tells the model what came of it. */
async function exec(io: LoopIO, s: LoopState, c: Call, send: Send, signal: AbortSignal): Promise<void> {
  s.used += 1;
  if (!c.known) return tell(s, c, 'There is no such tool.');
  const room = Math.min(RESULT_CHARS, s.budget - WRAPPER);
  if (room <= 0) return tell(s, c, 'Not run: no room left in the context.');
  if (!validArgs(c.args)) return failCall(io, s, c, send, 'The arguments were not a JSON object of a sensible size.');
  send({ t: 'tool', server: c.server, tool: c.tool });
  const out = await io.call(c.serverId, c.tool, c.args, signal);
  if (!out.ok) {
    send({ t: 'toolfail', server: c.server, tool: c.tool, reason: out.reason });
    return tell(s, c, block(io, c, fitText(io, out.text, room) || 'The tool failed.', null));
  }
  const text = fitText(io, out.text, room);
  const n = s.nextN++;
  send({
    t: 'toolresult',
    source: { n, kind: 'tool', server: c.server, tool: c.tool, args: c.args, summary: io.summary(out.text), text },
  });
  tell(s, c, block(io, c, text, n));
  if (s.resume) {
    s.resume = io.track(s.resume, { server: c.server, tool: c.tool, text });
    io.onResume(s.resume);
  }
}

/** Saves the paused run; null when it cannot wait (too big, or the store failed). */
async function park(io: LoopIO, s: LoopState, c: Call): Promise<string | null> {
  const state: LoopState = { ...s, current: c };
  if (bytes(state) > MAX_STATE) return null;
  try {
    return await io.store.save({ serverId: c.serverId, server: c.server, tool: c.tool, args: c.args, state });
  } catch {
    return null;
  }
}

/** Handles the rest of a batch in order; a call that needs approval saves the run and stops here. */
async function drain(io: LoopIO, s: LoopState, send: Send, signal: AbortSignal): Promise<Ended | 'ok'> {
  while (s.rest.length > 0) {
    const c = s.rest.shift()!;
    if (s.used >= MAX_CALLS) {
      tell(s, c, 'The limit of tool calls for this answer was reached.');
    } else if (hurry(io)) {
      tell(s, c, 'Not run: time limit.');
    } else if (!c.known || c.auto || !validArgs(c.args)) {
      await exec(io, s, c, send, signal);
    } else {
      const id = await park(io, s, c);
      if (id === null) {
        s.used += 1;
        failCall(io, s, c, send, 'This call could not wait for approval.');
        continue;
      }
      send({ t: 'approve', id, server: c.server, tool: c.tool, args: c.args, readOnly: c.readOnly });
      return 'paused';
    }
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
  let before = lastPreamble(s.messages);
  for (;;) {
    const open = s.used < MAX_CALLS && s.budget > WRAPPER && !hurry(io) && tools.defs.length > 0;
    const r = await round(io, s, open ? tools.defs : undefined, send, signal, before);
    if (!open || r.calls.length === 0) {
      send({ t: 'done' });
      return 'done';
    }
    if (r.text !== '') before = r.text;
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
  typeof v.budget === 'number' &&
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
  io.onResume(s.resume ?? null);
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
    tell(s, stored, 'The owner denied running this tool.');
  }
  if ((await drain(io, s, send, signal)) === 'paused') return 'paused';
  return runLoop(io, { ...s, rest: [] }, io.fit(tools, s.contextK), send, signal);
}
