import { describe, expect, it } from 'vitest';
import { connect, type Kit } from '../../../supabase/functions/ai/mcpClient';
import { INIT_RESULT, base, live, type Seen } from './aiToolsFakes';

/** The legacy HTTP+SSE transport: GET opens the stream, messages are POSTed to the endpoint it names. */
function legacy(endpoint = '/messages?session=7') {
  const posted: Seen[] = [];
  let push: (m: unknown) => void = () => {};
  const kit: Kit = {
    ...base,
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
        ...base,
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
      ...base,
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
      ...base,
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
