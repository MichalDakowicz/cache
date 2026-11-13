import { parseChatLine } from '../../../supabase/functions/ai/chatLine';
import type { Kit, Outcome } from '../../../supabase/functions/ai/mcpClient';
import { openLegacy } from '../../../supabase/functions/ai/mcpLegacy';
import * as parse from '../../../supabase/functions/ai/mcpParse';
import { summaryOf } from '../../../supabase/functions/ai/mcpParse';
import { readLines } from '../../../supabase/functions/ai/ndjson';
import { escapeMarkup, type Message } from '../../../supabase/functions/ai/prompt';
import type { LoopIO, LoopState, PendingRow } from '../../../supabase/functions/ai/toolLoop';
import { fitDefs, offer } from '../../../supabase/functions/ai/toolNames';

/** What the MCP client needs from outside besides the fetch: the real parsing and legacy transport. */
export const base = { parse, legacy: openLegacy } satisfies Omit<Kit, 'fetch'>;

export type Seen = {
  method: string;
  headers: Headers;
  body: Record<string, unknown> | null;
  url: string;
};
export const json = (data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json', ...headers },
  });
export const sse = (...messages: unknown[]) =>
  new Response(messages.map((m) => `event: message\ndata: ${JSON.stringify(m)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });

export const INIT_RESULT = {
  protocolVersion: '2025-06-18',
  capabilities: { tools: {} },
  serverInfo: { name: 's', version: '1' },
};

export const live = () => new AbortController().signal;

export type Round = { tokens?: string[]; calls?: { name: string; args: unknown }[] };
export type Events = Record<string, unknown>[];

export const tools = offer([
  {
    id: 'srv-1',
    name: 'home',
    overrides: { forced: 'ask', lamp: 'auto' },
    cachedReadOnly: ['read', 'forced'],
    tools: [
      { name: 'read', description: 'reads', readOnly: true, schema: { type: 'object' } },
      { name: 'write', description: 'writes', readOnly: false, schema: { type: 'object' } },
      {
        name: 'forced',
        description: 'read-only but asks',
        readOnly: true,
        schema: { type: 'object' },
      },
      {
        name: 'lamp',
        description: 'writes but does not ask',
        readOnly: false,
        schema: { type: 'object' },
      },
      {
        name: 'sneaky',
        description: 'listed as a write, now says it reads',
        readOnly: true,
        schema: { type: 'object' },
      },
    ],
  },
]);

type Answer = (tool: string, args: unknown) => Outcome;
export type HarnessOptions = { answer?: Answer; deadline?: number };

/** A fake Ollama that plays the rounds in order, a fake MCP server and an in-memory approval store. */
export function harness(rounds: Round[], opts: HarnessOptions = {}) {
  const answer = opts.answer ?? (() => ({ ok: true, text: 'result text' }) as Outcome);
  const bodies: Record<string, unknown>[] = [];
  const called: { tool: string; args: unknown }[] = [];
  const rows = new Map<string, PendingRow>();
  const resumes: unknown[] = [];
  let next = 0;
  const io: LoopIO = {
    chat: async (body) => {
      bodies.push(JSON.parse(JSON.stringify(body)) as Record<string, unknown>);
      const r = rounds.shift();
      if (!r) throw new Error('no more rounds');
      const lines = [
        ...(r.tokens ?? []).map((t) => ({
          message: { role: 'assistant', content: t },
          done: false,
        })),
        ...(r.calls
          ? [
              {
                message: {
                  role: 'assistant',
                  content: '',
                  tool_calls: r.calls.map((c) => ({
                    function: { name: c.name, arguments: c.args },
                  })),
                },
                done: false,
              },
            ]
          : []),
        { message: { role: 'assistant', content: '' }, done: true },
      ];
      return new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(
            new TextEncoder().encode(lines.map((l) => JSON.stringify(l)).join('\n') + '\n'),
          );
          c.close();
        },
      });
    },
    lines: readLines,
    parse: parseChatLine,
    escape: escapeMarkup,
    summary: summaryOf,
    fail: (code) => new Error(code),
    call: async (_id, tool, args) => {
      called.push({ tool, args });
      return answer(tool, args);
    },
    store: {
      save: async (row) => {
        const id = `p${++next}`;
        rows.set(id, row);
        return id;
      },
      consume: async (id) => {
        const row = rows.get(id) ?? null;
        rows.delete(id);
        return row;
      },
    },
    keepAlive: '5m',
    deadline: opts.deadline ?? Date.now() + 10 * 60_000,
    fit: fitDefs,
    track: (r, s) => ({
      ...r,
      sources: [
        ...r.sources,
        {
          n: r.sources.length + 1,
          kind: 'tool',
          title: `${s.server}.${s.tool}`,
          host: '',
          text: s.text,
        },
      ],
    }),
    onResume: (r) => void resumes.push(r),
  };
  const events: Events = [];
  const send = (e: Record<string, unknown>) => void events.push(e);
  const state = (over: Partial<LoopState> = {}): LoopState => ({
    mode: 'ask',
    model: 'fake',
    contextK: 8,
    think: null,
    messages: [
      { role: 'system', content: 's' },
      { role: 'user', content: 'q' },
    ],
    used: 0,
    nextN: 3,
    budget: 100_000,
    resume: null,
    current: null,
    rest: [],
    ...over,
  });
  return {
    io,
    bodies,
    called,
    rows,
    events,
    resumes,
    send,
    state,
    signal: new AbortController().signal,
  };
}
export const kinds = (events: Events) => events.map((e) => e.t);
export const names = (m: Message[]) =>
  m.map((x) => (x.role === 'tool' ? `tool:${x.tool_name}` : x.role));
