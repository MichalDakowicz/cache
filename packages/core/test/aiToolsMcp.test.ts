import { afterEach, describe, expect, it, vi } from 'vitest';
import { McpError, connect, type Kit } from '../../../supabase/functions/ai/mcpClient';
import * as parse from '../../../supabase/functions/ai/mcpParse';

const body = (text: string) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new TextEncoder().encode(text));
      c.close();
    },
  });
const events = async (text: string) => {
  const out = [];
  for await (const e of parse.readSse(body(text))) out.push(e);
  return out;
};

describe('server-sent events', () => {
  it('reads events with CRLF, LF and CR line ends, comments and multi-line data', async () => {
    expect(
      await events('event: message\r\ndata: {"a":1}\r\n\r\n: ping\n\ndata: x\ndata: y\n\n'),
    ).toEqual([
      { event: 'message', data: '{"a":1}' },
      { event: 'message', data: 'x\ny' },
    ]);
    expect(await events('event: endpoint\rdata: /m?s=1\r\r')).toEqual([
      { event: 'endpoint', data: '/m?s=1' },
    ]);
  });

  it('reads an event that is split across chunks and one without a closing blank line', async () => {
    const parts = ['event: mess', 'age\ndata: {"id"', ':1}\n', '\ndata: tail'];
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const p of parts) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    });
    const out = [];
    for await (const e of parse.readSse(stream)) out.push(e);
    expect(out).toEqual([
      { event: 'message', data: '{"id":1}' },
      { event: 'message', data: 'tail' },
    ]);
  });
});

describe('JSON-RPC answers', () => {
  it('finds the answer with the matching id, in a message or a batch', () => {
    expect(parse.answerFor({ jsonrpc: '2.0', id: 2, result: { a: 1 } }, 2)).toEqual({
      result: { a: 1 },
    });
    expect(parse.answerFor({ jsonrpc: '2.0', id: 3, result: {} }, 2)).toBeNull();
    expect(
      parse.answerFor(
        [
          { id: 1, result: 'a' },
          { id: 2, result: 'b' },
        ],
        2,
      ),
    ).toEqual({ result: 'b' });
    expect(parse.answerFor({ id: 2, error: { code: -1, message: 'nope' } }, 2)).toEqual({
      error: 'nope',
    });
    expect(parse.answerFor({ method: 'notifications/progress' }, 2)).toBeNull();
    expect(parse.answerFor('x', 2)).toBeNull();
  });
});

describe('tool lists and results', () => {
  it('shapes a list: description cut, read-only hint, big schemas dropped, duplicates ignored', () => {
    const tools = parse.shapeTools({
      tools: [
        {
          name: 'read',
          description: 'd'.repeat(500),
          annotations: { readOnlyHint: true },
          inputSchema: { type: 'object' },
        },
        {
          name: 'write',
          inputSchema: { type: 'object', properties: { x: { description: 'x'.repeat(3000) } } },
        },
        { name: 'read' },
        { name: '' },
        { description: 'no name' },
        'junk',
      ],
    });
    expect(tools.map((t) => t.name)).toEqual(['read', 'write']);
    expect(tools[0]).toMatchObject({ readOnly: true, schema: { type: 'object' } });
    expect(tools[0]!.description).toHaveLength(300);
    expect(tools[1]).toMatchObject({
      readOnly: false,
      description: '',
      schema: { type: 'object' },
    });
    expect(tools[1]!.schema).toEqual({ type: 'object' });
  });

  it('keeps at most 200 tools', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ name: `t${i}` }));
    expect(parse.shapeTools({ tools: many })).toHaveLength(200);
  });

  it('joins text parts, marks other parts and flags errors', () => {
    expect(
      parse.resultText({
        content: [
          { type: 'text', text: 'one' },
          { type: 'image', data: 'xx', mimeType: 'image/png' },
          { type: 'audio', data: 'xx' },
          { type: 'resource', resource: { uri: 'file:///x', text: 'secret' } },
          { type: 'text', text: 'two' },
        ],
      }),
    ).toEqual({ text: 'one\n[image]\n[audio]\n[resource]\ntwo', isError: false });
    expect(parse.resultText({ content: [{ type: 'text', text: 'bad' }], isError: true })).toEqual({
      text: 'bad',
      isError: true,
    });
    expect(parse.resultText({ structuredContent: { n: 1 } }).text).toBe('{"n":1}');
    expect(parse.resultText(null)).toEqual({ text: '', isError: false });
  });

  it('clips a result to 4,000 characters without splitting a surrogate pair', () => {
    const out = parse.resultText({
      content: [{ type: 'text', text: 'a'.repeat(3999) + '😀' + 'b' }],
    });
    expect(out.text).toBe('a'.repeat(3999));
    expect(
      parse.resultText({ content: [{ type: 'text', text: 'a'.repeat(9000) }] }).text,
    ).toHaveLength(4000);
  });

  it('summarises with the first non-empty line, 80 characters at most', () => {
    expect(parse.summaryOf('\n  \n  hello there \nsecond')).toBe('hello there');
    const long = parse.summaryOf('x'.repeat(200));
    expect(long).toHaveLength(80);
    expect(long.endsWith('…')).toBe(true);
    expect(parse.summaryOf('x'.repeat(80))).toBe('x'.repeat(80));
    expect(parse.summaryOf('')).toBe('');
  });
});

type Seen = { method: string; headers: Headers; body: Record<string, unknown> | null; url: string };
const json = (data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json', ...headers },
  });
const sse = (...messages: unknown[]) =>
  new Response(messages.map((m) => `event: message\ndata: ${JSON.stringify(m)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });

const INIT_RESULT = {
  protocolVersion: '2025-06-18',
  capabilities: { tools: {} },
  serverInfo: { name: 's', version: '1' },
};

/** A streamable HTTP server: initialize answers JSON with a session, tools/list answers an SSE stream. */
function streamable(opts: { calls?: (args: unknown) => unknown } = {}) {
  const seen: Seen[] = [];
  const kit: Kit = {
    parse,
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
const live = () => new AbortController().signal;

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
      parse,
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
      parse,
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
      parse,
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
        await connect('http://nas.lan/mcp', undefined, { parse, fetch: f }, live());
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
      parse,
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

/** The legacy HTTP+SSE transport: GET opens the stream, messages are POSTed to the endpoint it names. */
function legacy(endpoint = '/messages?session=7') {
  const posted: Seen[] = [];
  let push: (m: unknown) => void = () => {};
  const kit: Kit = {
    parse,
    fetch: async (url, init) => {
      if (init.method === 'GET') {
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            const enc = new TextEncoder();
            c.enqueue(enc.encode(`event: endpoint\ndata: ${endpoint}\n\n`));
            push = (m) => c.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify(m)}\n\n`));
            init.signal?.addEventListener('abort', () => c.close());
          },
        });
        return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
      }
      const b = JSON.parse(String(init.body)) as { id?: number; method: string };
      if (url.pathname === '/mcp') return new Response('', { status: 405 });
      posted.push({
        method: b.method,
        headers: new Headers(init.headers),
        body: b as Record<string, unknown>,
        url: url.href,
      });
      if (b.method === 'initialize') push({ jsonrpc: '2.0', id: b.id, result: INIT_RESULT });
      else if (b.method === 'tools/list')
        push({ jsonrpc: '2.0', id: b.id, result: { tools: [{ name: 'old' }] } });
      else if (b.method === 'tools/call')
        push({
          jsonrpc: '2.0',
          id: b.id,
          result: { content: [{ type: 'text', text: 'legacy ok' }] },
        });
      return new Response('Accepted', { status: 202 });
    },
  };
  return { kit, posted };
}

describe('the legacy HTTP+SSE fallback', () => {
  it('falls back when the first POST answers 405, posts to the named endpoint and reads the stream', async () => {
    const { kit, posted } = legacy();
    const c = await connect('http://nas.lan/mcp', 'tok', kit, live());
    expect((await c.listTools(live())).map((t) => t.name)).toEqual(['old']);
    expect(await c.callTool('old', {}, live())).toEqual({ ok: true, text: 'legacy ok' });
    expect(posted.map((p) => p.method)).toEqual([
      'initialize',
      'notifications/initialized',
      'tools/list',
      'tools/call',
    ]);
    expect(posted.every((p) => p.url === 'http://nas.lan/messages?session=7')).toBe(true);
    expect(posted.every((p) => p.headers.get('authorization') === 'Bearer tok')).toBe(true);
    c.close();
  });

  it('falls back on 400 and 404 too', async () => {
    for (const status of [400, 404]) {
      const l = legacy();
      const kit: Kit = {
        parse,
        fetch: (url, init) =>
          url.pathname === '/mcp' && init.method === 'POST'
            ? Promise.resolve(new Response('', { status }))
            : l.kit.fetch(url, init),
      };
      const c = await connect('http://nas.lan/mcp', undefined, kit, live());
      expect(await c.callTool('old', {}, live())).toMatchObject({ ok: true });
      c.close();
    }
  });

  it('refuses an endpoint on another origin', async () => {
    const { kit } = legacy('http://evil.example/messages');
    await expect(connect('http://nas.lan/mcp', undefined, kit, live())).rejects.toMatchObject({
      code: 'blocked',
    });
  });

  it('is not MCP when the GET answers something else', async () => {
    const kit: Kit = {
      parse,
      fetch: async (_u, init) =>
        init.method === 'GET'
          ? new Response('<html>', { headers: { 'content-type': 'text/html' } })
          : new Response('', { status: 405 }),
    };
    await expect(connect('http://nas.lan/mcp', undefined, kit, live())).rejects.toMatchObject({
      code: 'not_mcp',
    });
  });

  it('does not fall back on an auth error', async () => {
    const seen: string[] = [];
    const kit: Kit = {
      parse,
      fetch: async (_u, init) => {
        seen.push(String(init.method));
        return new Response('', { status: 401 });
      },
    };
    await expect(connect('http://nas.lan/mcp', undefined, kit, live())).rejects.toMatchObject({
      code: 'auth',
    });
    expect(seen).toEqual(['POST']);
  });
});
