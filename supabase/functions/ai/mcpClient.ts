// An MCP client over streamable HTTP (spec 2025-06-18) with the legacy HTTP+SSE transport as the
// fallback. The pure parsing and the fetch come in through `Kit`, so this file has no runtime
// imports and vitest can load it as it is; `mcp.ts` supplies the real ones. Nothing here logs.
import type * as Parse from './mcpParse.ts';
import type { McpTool, RpcAnswer } from './mcpParse.ts';

export const CALL_MS = 20_000;
const VERSION = '2025-06-18';
const MAX_PAGES = 5;
const FALLBACK_STATUS = [400, 404, 405];

export type Fetch = (url: URL, init: RequestInit) => Promise<Response>;
export type Kit = { fetch: Fetch; parse: typeof Parse };
export type McpErrorCode = 'unreachable' | 'auth' | 'not_mcp' | 'blocked' | 'failed';
export type Outcome =
  | { ok: true; text: string }
  | { ok: false; reason: 'unreachable' | 'failed'; text: string };
export type McpClient = {
  listTools(signal: AbortSignal): Promise<McpTool[]>;
  callTool(name: string, args: Record<string, unknown>, signal: AbortSignal): Promise<Outcome>;
  close(): void;
};

/** `status` is the HTTP status behind it, `detail` what a JSON-RPC error said. */
export class McpError extends Error {
  constructor(
    readonly code: McpErrorCode,
    readonly status: number | null = null,
    readonly detail = '',
  ) {
    super(code);
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

type Phase = 'init' | 'call';
interface Transport {
  request(method: string, params: unknown, outer: AbortSignal, phase: Phase): Promise<unknown>;
  notify(method: string, params: unknown, outer: AbortSignal): Promise<void>;
  version(v: string): void;
  close(): void;
}

/** An abort signal that also fires after `ms`. */
function limited(outer: AbortSignal, ms: number) {
  const ctl = new AbortController();
  let timed = false;
  const stop = () => ctl.abort();
  if (outer.aborted) ctl.abort();
  outer.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(() => {
    timed = true;
    ctl.abort();
  }, ms);
  return {
    signal: ctl.signal,
    timedOut: () => timed,
    done: () => {
      clearTimeout(timer);
      outer.removeEventListener('abort', stop);
    },
  };
}

const byStatus = (status: number, phase: Phase): McpError =>
  new McpError(
    status === 401 || status === 403
      ? 'auth'
      : status >= 500
        ? 'unreachable'
        : phase === 'init'
          ? 'not_mcp'
          : 'failed',
    status,
  );

/** What went wrong with a fetch that threw: a refused address, the call's own timeout or no answer. */
function netError(e: unknown, timedOut: boolean, phase: Phase): McpError {
  if (e instanceof McpError) return e;
  if ((e as { code?: unknown } | null)?.code === 'blocked') return new McpError('blocked');
  return new McpError(timedOut && phase === 'call' ? 'failed' : 'unreachable');
}

function unwrap(a: RpcAnswer, phase: Phase): unknown {
  if ('error' in a) throw new McpError(phase === 'call' ? 'failed' : 'not_mcp', null, a.error);
  return a.result;
}

const bad = (phase: Phase) => new McpError(phase === 'call' ? 'failed' : 'not_mcp');

class HttpTransport implements Transport {
  private id = 0;
  private session: string | null = null;
  private proto: string | null = null;
  constructor(
    private url: URL,
    private token: string | undefined,
    private kit: Kit,
  ) {}
  version(v: string) {
    this.proto = v;
  }
  close() {}

  private post(body: unknown, signal: AbortSignal): Promise<Response> {
    return this.kit.fetch(this.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(this.proto ? { 'MCP-Protocol-Version': this.proto } : {}),
        ...(this.session ? { 'Mcp-Session-Id': this.session } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
  }

  async request(method: string, params: unknown, outer: AbortSignal, phase: Phase): Promise<unknown> {
    const id = ++this.id;
    const lim = limited(outer, CALL_MS);
    const { parse } = this.kit;
    try {
      const res = await this.post({ jsonrpc: '2.0', id, method, params }, lim.signal);
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        throw byStatus(res.status, phase);
      }
      this.session = res.headers.get('mcp-session-id') ?? this.session;
      let answer: RpcAnswer | null = null;
      if ((res.headers.get('content-type') ?? '').includes('text/event-stream') && res.body) {
        for await (const ev of parse.readSse(res.body)) {
          answer = parse.answerFor(parse.parseJson(ev.data), id);
          if (answer) break;
        }
      } else {
        answer = parse.answerFor(parse.parseJson(await res.text()), id);
      }
      if (!answer) throw bad(phase);
      return unwrap(answer, phase);
    } catch (e) {
      throw netError(e, lim.timedOut(), phase);
    } finally {
      lim.done();
    }
  }

  async notify(method: string, params: unknown, outer: AbortSignal): Promise<void> {
    const lim = limited(outer, CALL_MS);
    try {
      const res = await this.post({ jsonrpc: '2.0', method, params }, lim.signal);
      await res.body?.cancel().catch(() => {});
    } catch {
      // A server that ignores the notification is still usable.
    } finally {
      lim.done();
    }
  }
}

type Waiter = { ok: (a: RpcAnswer) => void; fail: (e: McpError) => void };

/** The older transport: messages are POSTed to the endpoint the SSE stream names, answers come back on it. */
class LegacyTransport implements Transport {
  private id = 0;
  private waiting = new Map<number, Waiter>();
  private constructor(
    private endpoint: URL,
    private token: string | undefined,
    private kit: Kit,
    private ctl: AbortController,
  ) {}
  version() {}
  close() {
    this.ctl.abort();
  }

  static async open(
    url: URL,
    token: string | undefined,
    kit: Kit,
    outer: AbortSignal,
  ): Promise<LegacyTransport> {
    const ctl = new AbortController();
    const lim = limited(outer, CALL_MS);
    const stop = () => ctl.abort();
    lim.signal.addEventListener('abort', stop, { once: true });
    try {
      const res = await kit.fetch(url, {
        method: 'GET',
        headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: ctl.signal,
      });
      if (!res.ok) throw byStatus(res.status, 'init');
      if (!(res.headers.get('content-type') ?? '').includes('text/event-stream') || !res.body) {
        throw bad('init');
      }
      const events = kit.parse.readSse(res.body);
      for (;;) {
        const n = await events.next();
        if (n.done) throw bad('init');
        if (n.value.event !== 'endpoint') continue;
        let endpoint: URL;
        try {
          endpoint = new URL(n.value.data.trim(), url);
        } catch {
          throw bad('init');
        }
        if (endpoint.origin !== url.origin) throw new McpError('blocked');
        const t = new LegacyTransport(endpoint, token, kit, ctl);
        void t.pump(events);
        return t;
      }
    } catch (e) {
      ctl.abort();
      throw netError(e, lim.timedOut(), 'init');
    } finally {
      lim.signal.removeEventListener('abort', stop);
      lim.done();
    }
  }

  private async pump(events: AsyncGenerator<{ event: string; data: string }>): Promise<void> {
    const { parse } = this.kit;
    try {
      for await (const ev of events) {
        if (ev.event !== 'message') continue;
        const msg = parse.parseJson(ev.data);
        for (const [id, w] of this.waiting) {
          const a = parse.answerFor(msg, id);
          if (a) w.ok(a);
        }
      }
    } catch {
      // The stream ended: whatever still waits cannot be answered.
    } finally {
      for (const w of this.waiting.values()) w.fail(new McpError('unreachable'));
      this.waiting.clear();
    }
  }

  private async send(body: unknown, signal: AbortSignal): Promise<void> {
    const res = await this.kit.fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
    await res.body?.cancel().catch(() => {});
    if (!res.ok) throw byStatus(res.status, 'call');
  }

  async request(method: string, params: unknown, outer: AbortSignal, phase: Phase): Promise<unknown> {
    const id = ++this.id;
    const lim = limited(outer, CALL_MS);
    try {
      const answer = new Promise<RpcAnswer>((ok, fail) => this.waiting.set(id, { ok, fail }));
      const gone = new Promise<never>((_, reject) =>
        lim.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }),
      );
      answer.catch(() => {});
      gone.catch(() => {});
      await this.send({ jsonrpc: '2.0', id, method, params }, lim.signal);
      return unwrap(await Promise.race([answer, gone]), phase);
    } catch (e) {
      throw netError(e, lim.timedOut(), phase);
    } finally {
      this.waiting.delete(id);
      lim.done();
    }
  }

  async notify(method: string, params: unknown, outer: AbortSignal): Promise<void> {
    const lim = limited(outer, CALL_MS);
    try {
      await this.send({ jsonrpc: '2.0', method, params }, lim.signal);
    } catch {
      // see HttpTransport.notify
    } finally {
      lim.done();
    }
  }
}

const INIT = {
  protocolVersion: VERSION,
  capabilities: {},
  clientInfo: { name: 'cache', version: '1' },
};

/** Connects and initializes. Throws an McpError: unreachable, auth, not_mcp or blocked. */
export async function connect(
  address: string,
  token: string | undefined,
  kit: Kit,
  outer: AbortSignal,
): Promise<McpClient> {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new McpError('blocked');
  }
  let t: Transport = new HttpTransport(url, token, kit);
  try {
    let init: unknown;
    try {
      init = await t.request('initialize', INIT, outer, 'init');
    } catch (e) {
      if (!(e instanceof McpError) || !FALLBACK_STATUS.includes(e.status ?? 0)) throw e;
      t = await LegacyTransport.open(url, token, kit, outer);
      init = await t.request('initialize', INIT, outer, 'init');
    }
    if (!isRecord(init) || typeof init.protocolVersion !== 'string') throw new McpError('not_mcp');
    t.version(init.protocolVersion);
    await t.notify('notifications/initialized', {}, outer);
  } catch (e) {
    t.close();
    throw e;
  }
  const transport = t;
  return {
    close: () => transport.close(),
    async listTools(signal) {
      const raw: unknown[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const r = await transport.request('tools/list', cursor ? { cursor } : {}, signal, 'init');
        if (!isRecord(r) || !Array.isArray(r.tools)) throw new McpError('not_mcp');
        raw.push(...r.tools);
        cursor = typeof r.nextCursor === 'string' && r.nextCursor !== '' ? r.nextCursor : undefined;
        if (!cursor) break;
      }
      return kit.parse.shapeTools({ tools: raw });
    },
    async callTool(name, args, signal) {
      try {
        const r = kit.parse.resultText(
          await transport.request('tools/call', { name, arguments: args }, signal, 'call'),
        );
        return r.isError ? { ok: false, reason: 'failed', text: r.text } : { ok: true, text: r.text };
      } catch (e) {
        const err = e instanceof McpError ? e : new McpError('failed');
        const down = err.code === 'unreachable' || err.code === 'blocked';
        return { ok: false, reason: down ? 'unreachable' : 'failed', text: kit.parse.clip(err.detail, 300) };
      }
    },
  };
}
