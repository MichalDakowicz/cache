import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionFromKey } from '../src/secrets/session';

type Call = [string, ...unknown[]];
let log: Call[];
let result: { data: unknown; error: unknown };
let probeAnswer: { data: unknown; error: unknown };
let invoked: unknown[];

const builder = (table: string): unknown => {
  const proxy: unknown = new Proxy(() => undefined, {
    get(_t, method: string) {
      if (method === 'then') return (resolve: (v: unknown) => void) => resolve(result);
      return (...args: unknown[]) => {
        log.push([`${table}.${method}`, ...args]);
        return proxy;
      };
    },
  });
  return proxy;
};

vi.mock('../src/auth', () => ({
  getClient: () => ({
    from: builder,
    functions: {
      invoke: (_name: string, o: unknown) => {
        invoked.push(o);
        return Promise.resolve(probeAnswer);
      },
    },
  }),
}));

const { addServer, probeServer, toolsForRequest, setChatTools } = await import('../src/ai/mcp');
const { sealJson } = await import('../src/secrets/session');

const newSession = async () =>
  sessionFromKey(
    await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]),
  );

beforeEach(() => {
  log = [];
  invoked = [];
  result = { data: null, error: null };
  probeAnswer = { data: { ok: true, tools: [] }, error: null };
});

describe('addServer', () => {
  const row = {
    id: 's1',
    name: 'home',
    url: 'http://h/mcp',
    token_nonce: '\x00',
    tools: [{ name: 'a', description: 'd', readOnly: true }],
    overrides: {},
    on_default: false,
  };

  it('probes first and saves nothing when the server does not answer', async () => {
    probeAnswer = { data: { ok: false, code: 'unreachable' }, error: null };
    expect(await addServer({ name: 'home', url: 'http://h/mcp' }, await newSession())).toEqual({
      ok: false,
    });
    expect(log).toEqual([]);
  });

  it('seals the token before the insert and never hands it back', async () => {
    probeAnswer = { data: { ok: true, tools: row.tools }, error: null };
    result = { data: row, error: null };
    const out = await addServer(
      { name: 'home', url: 'http://h/mcp', token: ' secret-token ' },
      await newSession(),
    );
    expect(invoked).toEqual([
      { body: { op: 'mcp_tools', url: 'http://h/mcp', token: 'secret-token' } },
    ]);
    const insert = log.find(([m]) => m === 'ai_mcp_servers.insert')?.[1] as Record<string, unknown>;
    expect(String(insert.token_ciphertext).startsWith('\\x')).toBe(true);
    expect(String(insert.token_nonce).startsWith('\\x')).toBe(true);
    expect(JSON.stringify(insert)).not.toContain('secret-token');
    expect(out).toMatchObject({ ok: true, server: { id: 's1', hasToken: true } });
    expect(JSON.stringify(out)).not.toContain('secret-token');
  });

  it('stores no token columns when none was typed', async () => {
    result = { data: { ...row, token_nonce: null }, error: null };
    await addServer({ name: 'home', url: 'http://h/mcp' }, await newSession());
    const insert = log.find(([m]) => m === 'ai_mcp_servers.insert')?.[1] as Record<string, unknown>;
    expect(insert).not.toHaveProperty('token_ciphertext');
  });
});

describe('probeServer', () => {
  it('does not probe a server with a token while secrets are locked', async () => {
    const session = await newSession();
    session.lock();
    const server = { id: 's1', hasToken: true } as never;
    expect(await probeServer(server, session)).toEqual({ ok: false });
    expect(await probeServer(server, null)).toEqual({ ok: false });
    expect(invoked).toEqual([]);
  });
});

describe('toolsForRequest', () => {
  const rows = async (session: Awaited<ReturnType<typeof newSession>>) => {
    const sealed = await sealJson(session, 'tok');
    return [
      { id: 'a', name: 'plain', token_ciphertext: null, token_nonce: null },
      {
        id: 'b',
        name: 'github',
        token_ciphertext: sealed.ciphertext,
        token_nonce: sealed.nonce,
      },
    ];
  };

  it('opens the token with the session', async () => {
    const session = await newSession();
    result = { data: await rows(session), error: null };
    expect(await toolsForRequest(['b', 'a'], session)).toEqual({
      tools: [{ id: 'b', token: 'tok' }, { id: 'a' }],
      skipped: [],
    });
  });

  it('skips a server with a token by name while locked, and keeps the others', async () => {
    const session = await newSession();
    result = { data: await rows(session), error: null };
    session.lock();
    expect(await toolsForRequest(['a', 'b'], session)).toEqual({
      tools: [{ id: 'a' }],
      skipped: ['github'],
    });
    expect((await toolsForRequest(['a', 'b'], null)).skipped).toEqual(['github']);
  });

  it('drops unknown ids and carries at most 8 servers', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      id: `s${i}`,
      name: `n${i}`,
      token_ciphertext: null,
      token_nonce: null,
    }));
    result = { data: many, error: null };
    const out = await toolsForRequest(['gone', ...many.map((r) => r.id), 's0'], null);
    expect(out.tools.map((t) => t.id)).toEqual(many.slice(0, 8).map((r) => r.id));
  });

  it('asks nothing for no ids', async () => {
    expect(await toolsForRequest([], null)).toEqual({ tools: [], skipped: [] });
    expect(log).toEqual([]);
  });
});

describe('setChatTools', () => {
  it('writes the chat tools column', async () => {
    await setChatTools('c1', ['a']);
    expect(log).toContainEqual(['ai_chats.update', { tools: ['a'] }]);
  });
});
