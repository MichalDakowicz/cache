// Pure helpers for the MCP client: server-sent events, JSON-RPC answers, tool lists and results.
// No imports and no Deno APIs, so vitest can load this file as it is.

export const MAX_RESULT = 4000;
export const MAX_DESCRIPTION = 300;
export const MAX_TOOLS_PER_SERVER = 200;
const MAX_SUMMARY = 80;

export type McpTool = {
  name: string;
  description: string;
  readOnly: boolean;
  /** The tool's JSON Schema, only as far as it is small enough to offer to the model. */
  schema: Record<string, unknown>;
};
export type RpcAnswer = { result: unknown } | { error: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The first n characters, never ending in half of a surrogate pair. */
export const clip = (s: string, n: number): string => {
  const t = s.slice(0, n);
  const last = t.charCodeAt(t.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? t.slice(0, -1) : t;
};

export type SseEvent = { event: string; data: string };

/** The events of a text/event-stream body (CRLF, LF or CR line ends; comments ignored). */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let event = '';
  let data: string[] = [];
  const line = (l: string): SseEvent | null => {
    if (l === '') {
      const out = data.length > 0 ? { event: event || 'message', data: data.join('\n') } : null;
      event = '';
      data = [];
      return out;
    }
    if (l.startsWith(':')) return null;
    const at = l.indexOf(':');
    const field = at < 0 ? l : l.slice(0, at);
    const value = at < 0 ? '' : l.slice(at + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
    return null;
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      for (;;) {
        // A lone CR at the very end may be half of a CRLF: wait for the next chunk.
        const m = /\r\n|\n|\r(?!$)/.exec(buf);
        if (!m) break;
        const out = line(buf.slice(0, m.index));
        buf = buf.slice(m.index + m[0].length);
        if (out) yield out;
      }
    }
    buf += dec.decode();
    for (const l of buf.split(/\r\n|\n|\r/)) {
      const out = line(l);
      if (out) yield out;
    }
    const last = line('');
    if (last) yield last;
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** The JSON-RPC response with `id` in a message (or a batch of them); null when it is not one. */
export function answerFor(message: unknown, id: number): RpcAnswer | null {
  const list = Array.isArray(message) ? message : [message];
  for (const m of list) {
    if (!isRecord(m) || m.id !== id) continue;
    if (isRecord(m.error)) {
      return { error: typeof m.error.message === 'string' ? clip(m.error.message, 300) : 'error' };
    }
    if ('result' in m) return { result: m.result };
  }
  return null;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The tools of a tools/list result that have a usable name; description cut, schema kept when ≤ 2 KB. */
export function shapeTools(result: unknown): McpTool[] {
  const list = isRecord(result) && Array.isArray(result.tools) ? result.tools : [];
  const out: McpTool[] = [];
  const seen = new Set<string>();
  for (const t of list) {
    if (!isRecord(t) || typeof t.name !== 'string' || t.name === '' || t.name.length > 128) continue;
    if (seen.has(t.name)) continue;
    seen.add(t.name);
    const ann = isRecord(t.annotations) ? t.annotations : {};
    const small =
      isRecord(t.inputSchema) && JSON.stringify(t.inputSchema).length <= 2048
        ? t.inputSchema
        : { type: 'object' };
    out.push({
      name: t.name,
      description: typeof t.description === 'string' ? clip(t.description, MAX_DESCRIPTION) : '',
      readOnly: ann.readOnlyHint === true,
      schema: small,
    });
    if (out.length >= MAX_TOOLS_PER_SERVER) break;
  }
  return out;
}

/** The text a tool answered: its text parts joined, other parts as placeholders; clipped. */
export function resultText(result: unknown): { text: string; isError: boolean } {
  const r = isRecord(result) ? result : {};
  const parts: string[] = [];
  if (Array.isArray(r.content)) {
    for (const p of r.content) {
      if (!isRecord(p)) continue;
      if (p.type === 'text' && typeof p.text === 'string') parts.push(p.text);
      else if (p.type === 'image') parts.push('[image]');
      else if (p.type === 'audio') parts.push('[audio]');
      else if (p.type === 'resource' || p.type === 'resource_link') parts.push('[resource]');
    }
  }
  if (parts.length === 0 && r.structuredContent !== undefined) {
    parts.push(JSON.stringify(r.structuredContent));
  }
  return { text: clip(parts.join('\n'), MAX_RESULT), isError: r.isError === true };
}

/** The first line worth showing (not bare punctuation like "{"), whitespace collapsed, at most 80 characters. */
export function summaryOf(text: string): string {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
  const line = lines.find((l) => (l.match(/[\p{L}\p{N}]/gu) ?? []).length >= 3);
  const first = line
    ? line.replace(/^"([^"]+)":/, '$1:').replace(/\s*[{[,]$/, '')
    : lines.filter((l) => l !== '').join(' ');
  return first.length <= MAX_SUMMARY ? first : `${clip(first, MAX_SUMMARY - 1).trimEnd()}…`;
}
