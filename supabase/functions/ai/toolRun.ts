// Tools for Ask and Research: connects the servers a chat switched on, then runs the loop of
// toolLoop.ts against the real Ollama, MCP servers and approval store.
import type { AskRequest, ToolRef } from './askRequest.ts';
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
import { resumeLoop, runLoop, type LoopIO, type LoopState, type Think, type Tools } from './toolLoop.ts';
import { offer, type ServerTools } from './toolNames.ts';

/** The servers of a request, connected, with what the model is offered from them. */
export type ToolKit = { tools: Tools; io: LoopIO; defsChars: number; close: () => void };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function overridesOf(v: unknown): Record<string, 'ask' | 'auto'> {
  const out: Record<string, 'ask' | 'auto'> = {};
  if (isRecord(v)) for (const [k, o] of Object.entries(v)) if (o === 'ask' || o === 'auto') out[k] = o;
  return out;
}

/**
 * Connects the servers the request names (unknown ids are ignored; a server that does not answer is
 * left out, so the model never sees what it cannot call) and lists their tools.
 */
export async function connectTools(ctx: Ctx, req: AskRequest, signal: AbortSignal): Promise<ToolKit> {
  const refs: ToolRef[] = req.tools;
  const rows = refs.length
    ? ((
        await ctx.db
          .from('ai_mcp_servers')
          .select('id, name, url, overrides')
          .in('id', refs.map((r) => r.id))
      ).data as { id: string; name: string; url: string; overrides: unknown }[] | null) ?? []
    : [];
  const clients = new Map<string, McpClient>();
  const servers = (
    await Promise.all(
      refs.map(async (ref): Promise<ServerTools | null> => {
        const row = rows.find((r) => r.id === ref.id);
        if (!row) return null;
        try {
          const client = await connectMcp(row.url, ref.token ?? undefined, signal);
          clients.set(row.id, client);
          const tools = await client.listTools(signal);
          return { id: row.id, name: row.name, overrides: overridesOf(row.overrides), tools };
        } catch {
          clients.get(row.id)?.close();
          clients.delete(row.id);
          return null;
        }
      }),
    )
  ).filter((s): s is ServerTools => s !== null && s.tools.length > 0);

  const tools = offer(servers);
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
    store: ctx.pending(req.chat ?? '', req.position),
    keepAlive: CHAT_KEEP_ALIVE,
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
  signal: AbortSignal,
): Promise<{ kit: ToolKit | null; caps: { thinks: boolean; tools: boolean } | null }> {
  if (req.mode === 'find' || req.tools.length === 0) return { kit: null, caps: null };
  const caps = await modelCaps(ctx.ollama, model);
  if (!caps.tools) return { kit: null, caps };
  const kit = await connectTools(ctx, req, signal);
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
};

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
    current: null,
    rest: [],
  };
  await runLoop(kit.io, s, kit.tools, send, signal);
}

/** Goes on with a paused run after the owner's decision (a new request). */
export const continueRun =
  (ctx: Ctx, req: AskRequest) => async (send: Send, signal: AbortSignal) => {
    const approval = req.approval!;
    const kit = await connectTools(ctx, req, signal);
    try {
      const ended = await resumeLoop(kit.io, approval.id, approval.allow, kit.tools, send, signal);
      if (ended === 'not_found') throw new StreamError('not_found');
    } finally {
      kit.close();
    }
  };
