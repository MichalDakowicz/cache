// The older MCP transport (HTTP+SSE): messages are POSTed to the endpoint the SSE stream names and
// the answers come back on that stream. Like mcpClient.ts it has no runtime imports (vitest loads
// it as it is): the helpers it shares with the client come in as `core`.
import type { Core, Kit, McpError, Phase, Transport } from './mcpClient.ts';
import type { RpcAnswer } from './mcpParse.ts';

type Waiter = { ok: (a: RpcAnswer) => void; fail: (e: McpError) => void };

class LegacyTransport implements Transport {
  private id = 0;
  private waiting = new Map<number, Waiter>();
  private constructor(
    private endpoint: URL,
    private token: string | undefined,
    private kit: Kit,
    private ctl: AbortController,
    private core: Core,
  ) {}
  version() {}
  close() {
    this.ctl.abort();
  }

  static async open(
    core: Core,
    url: URL,
    token: string | undefined,
    kit: Kit,
    outer: AbortSignal,
  ): Promise<LegacyTransport> {
    const { McpError, byStatus, bad, netError, limited, callMs } = core;
    const ctl = new AbortController();
    const lim = limited(outer, callMs);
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
        const t = new LegacyTransport(endpoint, token, kit, ctl, core);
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
      for (const w of this.waiting.values()) w.fail(new this.core.McpError('unreachable'));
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
    if (!res.ok) throw this.core.byStatus(res.status, 'call');
  }

  async request(method: string, params: unknown, outer: AbortSignal, phase: Phase): Promise<unknown> {
    const { limited, callMs, netError, unwrap } = this.core;
    const id = ++this.id;
    const lim = limited(outer, callMs);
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
    const lim = this.core.limited(outer, this.core.callMs);
    try {
      await this.send({ jsonrpc: '2.0', method, params }, lim.signal);
    } catch {
      // A server that ignores the notification is still usable.
    } finally {
      lim.done();
    }
  }
}

export const openLegacy = LegacyTransport.open.bind(LegacyTransport);
