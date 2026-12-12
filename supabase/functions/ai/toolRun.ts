// Tools for Ask and Research: connects the servers a chat switched on, then runs the loop of
// toolLoop.ts against the real Ollama, MCP servers and approval store.
import { MAX_RESUME, type AskRequest, type Resume, type ToolRef } from './askRequest.ts';
import { addToolSource } from './askText.ts';
import { STREAM_CAP_MS } from './budget.ts';
import { parseChatLine } from './chatLine.ts';
import type { Ctx } from './ctx.ts';
import { CHAT_KEEP_ALIVE } from './embed.ts';
import { connectMcp } from './mcp.ts';
import type { McpClient } from './mcpClient.ts';
import { summaryOf } from './mcpParse.ts';
import { readLines } from './ndjson.ts';
import { FIRST_BYTE_MS, modelCaps, postStream } from './ollamaStream.ts';
import { escapeMarkup, type Message } from './prompt.ts';
import { StreamError, type Send } from './sse.ts';
import { resumeLoop, runLoop } from './toolLoop.ts';
import { fitDefs, offer, type ServerTools } from './toolNames.ts';
import type { LoopIO, LoopState, Think, Tools } from './toolTypes.ts';

// Connecting to all the servers of a request (initialize and list) shares this much time.
const CONNECT_MS = 20_000;
// The part of the window kept for the answer when tool results are let in.
const ANSWER_SHARE = 0.125;

/** The servers of a request, connected, with what the model is offered from them. */
export type ToolKit = { tools: Tools; io: LoopIO; defsChars: number; close: () => void };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function overridesOf(v: unknown): Record<string, 'ask' | 'auto'> {
  const out: Record<string, 'ask' | 'auto'> = {};
  if (isRecord(v)) for (const [k, o] of Object.entries(v)) if (o === 'ask' || o === 'auto') out[k] = o;
  return out;
}

/** The names the saved list of a server marks read-only. */
function cachedReadOnly(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((t) => (isRecord(t) && t.readOnly === true && typeof t.name === 'string' ? [t.name] : []));
}

/**
 * Connects the servers the request names (unknown ids are ignored; a server that does not answer is
 * left out, so the model never sees what it cannot call) and lists their tools. `contextK` is the
 * window the offer must fit; a resumed run passes null and fits it once it knows its own.
 */
export async function connectTools(
  ctx: Ctx,
  req: AskRequest,
  signal: AbortSignal,
  contextK: number | null,
  onResume: (r: Resume | null) => void,
): Promise<ToolKit> {
  const refs: ToolRef[] = req.tools;
  const rows = refs.length
    ? ((
        await ctx.db
          .from('ai_mcp_servers')
          .select('id, name, url, overrides, tools')
          .in('id', refs.map((r) => r.id))
      ).data as { id: string; name: string; url: string; overrides: unknown; tools: unknown }[] | null) ?? []
    : [];
  const clients = new Map<string, McpClient>();
  // One budget for every server, whichever is slow: they connect side by side.
  const limit = new AbortController();
  const stop = () => limit.abort();
  signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, CONNECT_MS);
  const connected = (
    await Promise.all(
      refs.map(async (ref): Promise<ServerTools | null> => {
        const row = rows.find((r) => r.id === ref.id);
        if (!row) return null;
        try {
          const client = await connectMcp(row.url, ref.token ?? undefined, limit.signal);
          clients.set(row.id, client);
          const tools = await client.listTools(limit.signal);
          return {
            id: row.id,
            name: row.name,
            overrides: overridesOf(row.overrides),
            cachedReadOnly: cachedReadOnly(row.tools),
            tools,
          };
        } catch {
          clients.get(row.id)?.close();
          clients.delete(row.id);
          return null;
        }
      }),
    )
  ).filter((s): s is ServerTools => s !== null && s.tools.length > 0);
  clearTimeout(timer);
  signal.removeEventListener('abort', stop);

  const all = offer(connected);
  const tools = contextK === null ? all : fitDefs(all, contextK);
  const io: LoopIO = {
    chat: (body, sig) => postStream(ctx.ollama, '/api/chat', body, sig, FIRST_BYTE_MS, 'model_missing'),
    lines: readLines,
    parse: parseChatLine,
    escape: escapeMarkup,
    summary: summaryOf,
    fail: (code) => new StreamError(code, 'ollama tools'),
    call: async (serverId, tool, args, sig) => {
      const client = clients.get(serverId);
      return client ? client.callTool(tool, args, sig) : { ok: false, reason: 'unreachable', text: '' };
    },
    // A request with servers or a decision always carries its chat and turn (see askRequest.ts).
    store: ctx.pending(req.chat ?? '', req.position ?? 0, req.workspace),
    keepAlive: CHAT_KEEP_ALIVE,
    deadline: ctx.started + STREAM_CAP_MS,
    fit: fitDefs,
    track: (r, source) => addToolSource(r, source, MAX_RESUME),
    onResume,
  };
  return {
    tools,
    io,
    defsChars: JSON.stringify(tools.defs).length,
    close: () => clients.forEach((c) => c.close()),
  };
}

/** The tools to offer this request, or null: none switched on, a model that cannot use them or no server answering. */
export async function offerTools(
  ctx: Ctx,
  req: AskRequest,
  model: string,
  contextK: number,
  signal: AbortSignal,
  onResume: (r: Resume | null) => void,
): Promise<{ kit: ToolKit | null; caps: { thinks: boolean; tools: boolean } | null }> {
  if (req.mode === 'find' || req.tools.length === 0) return { kit: null, caps: null };
  const caps = await modelCaps(ctx.ollama, model);
  if (!caps.tools) return { kit: null, caps };
  const kit = await connectTools(ctx, req, signal, contextK, onResume);
  if (kit.tools.defs.length > 0) return { kit, caps };
  kit.close();
  return { kit: null, caps };
}

export type ToolWrite = {
  mode: 'ask' | 'research';
  model: string;
  contextK: number;
  think: Think | undefined;
  messages: Message[];
  /** The number the first tool result gets: after every note, doc and page. */
  nextN: number;
  /** Research: what a write-up cut off by the time cap goes on with (tool results join it). */
  resume: Resume | null;
};

/** The characters of the window the tool results may take: what the prompt and the offer leave, less the answer's share. */
function resultBudget(w: ToolWrite, defsChars: number): number {
  const window = Math.floor(w.contextK * 1024 * 2.5);
  const prompt = w.messages.reduce((n, m) => n + m.content.length, 0);
  return window - prompt - defsChars - Math.floor(window * ANSWER_SHARE);
}

/** The write-up with tools: ends with `done`, or (a call waits for approval) with `approve`. */
export async function answerWithTools(kit: ToolKit, w: ToolWrite, send: Send, signal: AbortSignal): Promise<void> {
  const s: LoopState = {
    mode: w.mode,
    model: w.model,
    contextK: w.contextK,
    think: w.think ?? null,
    messages: w.messages,
    used: 0,
    nextN: w.nextN,
    budget: resultBudget(w, kit.defsChars),
    resume: w.resume,
    current: null,
    rest: [],
  };
  await runLoop(kit.io, s, kit.tools, send, signal);
}

/** Goes on with a paused run after the owner's decision (a new request). */
export const continueRun =
  (ctx: Ctx, req: AskRequest, onResume: (r: Resume | null) => void) =>
  async (send: Send, signal: AbortSignal) => {
    const approval = req.approval!;
    const kit = await connectTools(ctx, req, signal, null, onResume);
    try {
      const ended = await resumeLoop(kit.io, approval.id, approval.allow, kit.tools, send, signal);
      if (ended === 'not_found') throw new StreamError('not_found');
    } finally {
      kit.close();
    }
  };
