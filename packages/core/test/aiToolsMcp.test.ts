import { afterEach, describe, expect, it, vi } from 'vitest';
import { McpError, connect, type Kit } from '../../../supabase/functions/ai/mcpClient';
import { INIT_RESULT, base, json, live, sse, type Seen } from './aiToolsFakes';

/** A streamable HTTP server: initialize answers JSON with a session, tools/list answers an SSE stream. */
function streamable(opts: { calls?: (args: unknown) => unknown } = {}) {
  const seen: Seen[] = [];
  const kit: Kit = {
    ...base,
    fetch: async (url, init) => {
      const b = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      seen.push({
        method: String(b?.method ?? init.method),
        headers: new Headers(init.headers),
        body: b,
        url: url.href,
      });
      switch (b?.method) {
        case 'initialize':
          return json(
            { jsonrpc: '2.0', id: b.id, result: INIT_RESULT },
            { 'Mcp-Session-Id': 'sess-1' },
          );
        case 'notifications/initialized':
          return new Response(null, { status: 202 });
        case 'tools/list': {
          const cursor = (b.params as { cursor?: string }).cursor;
          return sse(
            { jsonrpc: '2.0', method: 'notifications/message', params: {} },
            { jsonrpc: '2.0', id: 999, result: {} },
            cursor
              ? { jsonrpc: '2.0', id: b.id, result: { tools: [{ name: 'page2' }] } }
              : {
                  jsonrpc: '2.0',
                  id: b.id,
                  result: {
                    tools: [{ name: 'page1', annotations: { readOnlyHint: true } }],
                    nextCursor: 'c2',
                  },
                },
          );
        }
        case 'tools/call':
          return json({
            jsonrpc: '2.0',
            id: b.id,
            result: opts.calls
              ? opts.calls(b.params)
              : { content: [{ type: 'text', text: 'done' }] },
          });
        default:
          return new Response('no', { status: 404 });
      }
    },
  };
  return { kit, seen };
}

describe('the streamable HTTP client', () => {
  it('initializes, sends the session and protocol version after it, and lists tools across pages', async () => {
    const { kit, seen } = streamable();
    const c = await connect('http://nas.lan/mcp', undefined, kit, live());
    const tools = await c.listTools(live());
    expect(tools.map((t) => t.name)).toEqual(['page1', 'page2']);
    expect(tools[0]!.readOnly).toBe(true);

    expect(seen.map((s) => s.method)).toEqual([
      'initialize',
      'notifications/initialized',
      'tools/list',
      'tools/list',
    ]);
    const [init, ...rest] = seen;
    expect(init!.headers.get('accept')).toBe('application/json, text/event-stream');
    expect(init!.headers.get('mcp-session-id')).toBeNull();
    expect(init!.headers.get('mcp-protocol-version')).toBeNull();
    expect(init!.body!.params).toMatchObject({ protocolVersion: '2025-06-18' });
    for (const s of rest) {
      expect(s.headers.get('mcp-session-id')).toBe('sess-1');
      expect(s.headers.get('mcp-protocol-version')).toBe('2025-06-18');
    }
    expect(seen[3]!.body!.params).toEqual({ cursor: 'c2' });
  });

  it('sends a bearer token only when one was given', async () => {
    const a = streamable();
    await connect('http://nas.lan/mcp', 'tok-123', a.kit, live());
    expect(a.seen.every((s) => s.headers.get('authorization') === 'Bearer tok-123')).toBe(true);
    const b = streamable();
    await connect('http://nas.lan/mcp', undefined, b.kit, live());
    expect(b.seen.every((s) => s.headers.get('authorization') === null)).toBe(true);
  });

  it('stops after 5 pages', async () => {
    const calls: unknown[] = [];
    const kit: Kit = {
      ...base,
      fetch: async (_u, init) => {
        const b = JSON.parse(String(init.body)) as { id: number; method: string };
        calls.push(b.method);
        if (b.method === 'initialize') return json({ id: b.id, result: INIT_RESULT });
        if (b.method.startsWith('notifications/')) return new Response(null, { status: 202 });
        return json({
          id: b.id,
          result: { tools: [{ name: `t${calls.length}` }], nextCursor: 'more' },
        });
      },
    };
    const c = await connect('http://nas.lan/mcp', undefined, kit, live());
    expect(await c.listTools(live())).toHaveLength(5);
    expect(calls.filter((m) => m === 'tools/list')).toHaveLength(5);
  });

  it('calls a tool and returns its text; an isError result is a failure that keeps the text', async () => {
    const ok = await connect('http://nas.lan/mcp', undefined, streamable().kit, live());
    expect(await ok.callTool('x', { a: 1 }, live())).toEqual({ ok: true, text: 'done' });
    const bad = streamable({
      calls: () => ({ content: [{ type: 'text', text: 'disk full' }], isError: true }),
    });
    const c = await connect('http://nas.lan/mcp', undefined, bad.kit, live());
    expect(await c.callTool('x', {}, live())).toEqual({
      ok: false,
      reason: 'failed',
      text: 'disk full',
    });
    const call = bad.seen.find((s) => s.method === 'tools/call');
    expect(call!.body!.params).toEqual({ name: 'x', arguments: {} });
  });

  it('turns a JSON-RPC error into a failed call', async () => {
    const kit: Kit = {
      ...base,
      fetch: async (_u, init) => {
        const b = JSON.parse(String(init.body)) as { id: number; method: string };
        if (b.method === 'initialize') return json({ id: b.id, result: INIT_RESULT });
        if (b.method.startsWith('notifications/')) return new Response(null, { status: 202 });
        return json({ id: b.id, error: { code: -32602, message: 'bad params' } });
      },
    };
    const c = await connect('http://nas.lan/mcp', undefined, kit, live());
    expect(await c.callTool('x', {}, live())).toEqual({
      ok: false,
      reason: 'failed',
      text: 'bad params',
    });
  });

  it('says unreachable for a network error or a 5xx during a call', async () => {
    let mode: 'net' | 'five' | 'ok' = 'ok';
    const kit: Kit = {
      ...base,
      fetch: async (_u, init) => {
        const b = JSON.parse(String(init.body)) as { id: number; method: string };
        if (b.method === 'initialize') return json({ id: b.id, result: INIT_RESULT });
        if (b.method.startsWith('notifications/')) return new Response(null, { status: 202 });
        if (mode === 'net') throw new TypeError('refused');
        return new Response('boom', { status: 503 });
      },
    };
    const c = await connect('http://nas.lan/mcp', undefined, kit, live());
    mode = 'net';
    expect(await c.callTool('x', {}, live())).toMatchObject({ ok: false, reason: 'unreachable' });
    mode = 'five';
    expect(await c.callTool('x', {}, live())).toMatchObject({ ok: false, reason: 'unreachable' });
  });

  it('maps connect failures to the op codes', async () => {
    const attempt = async (f: Kit['fetch']) => {
      try {
        await connect('http://nas.lan/mcp', undefined, { ...base, fetch: f }, live());
        return 'connected';
      } catch (e) {
        return e instanceof McpError ? e.code : 'other';
      }
    };
    expect(await attempt(async () => new Response('', { status: 401 }))).toBe('auth');
    expect(await attempt(async () => new Response('', { status: 403 }))).toBe('auth');
    expect(await attempt(async () => new Response('', { status: 502 }))).toBe('unreachable');
    expect(
      await attempt(async () => {
        throw new TypeError('refused');
      }),
    ).toBe('unreachable');
    expect(
      await attempt(
        async () => new Response('<html>hi</html>', { headers: { 'content-type': 'text/html' } }),
      ),
    ).toBe('not_mcp');
    expect(await attempt(async () => json({ hello: 'world' }))).toBe('not_mcp');
    expect(await attempt(async () => new Response('', { status: 418 }))).toBe('not_mcp');
    expect(
      await attempt(async () => {
        throw Object.assign(new Error('blocked'), { code: 'blocked' });
      }),
    ).toBe('blocked');
  });

  it('refuses an address that is not a URL', async () => {
    await expect(connect('not a url', undefined, streamable().kit, live())).rejects.toMatchObject({
      code: 'blocked',
    });
  });
});

describe('timeouts', () => {
  afterEach(() => vi.useRealTimers());

  it('gives up on a call after 20 s as failed, and on a connect as unreachable', async () => {
    vi.useFakeTimers();
    let hang = false;
    const kit: Kit = {
      ...base,
      fetch: (_u, init) => {
        const b = JSON.parse(String(init.body)) as { id: number; method: string };
        if (!hang && b.method === 'initialize')
          return Promise.resolve(json({ id: b.id, result: INIT_RESULT }));
        if (!hang && b.method.startsWith('notifications/'))
          return Promise.resolve(new Response(null, { status: 202 }));
        return new Promise((_, reject) =>
          init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
        );
      },
    };
    const c = await connect('http://nas.lan/mcp', undefined, kit, live());
    hang = true;
    const call = c.callTool('slow', {}, live());
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await call).toMatchObject({ ok: false, reason: 'failed' });

    const conn = connect('http://nas.lan/mcp', undefined, kit, live()).catch(
      (e: McpError) => e.code,
    );
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await conn).toBe('unreachable');
  });
});
