import { describe, expect, it, vi } from 'vitest';
import { fetchServerConfig } from '../src/config';
import { signIn } from '../src/auth';
import { authSecretFor } from '../src/authSecret';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

const CONFIG = { apiUrl: 'https://api.test/', anonKey: 'anon' };

describe('fetchServerConfig', () => {
  it('reads config.json from the server address', async () => {
    const f = vi.fn<(url: string) => Promise<Response>>(async () => json(CONFIG));
    await expect(fetchServerConfig('https://cache.test', f as never)).resolves.toEqual({
      apiUrl: 'https://api.test',
      anonKey: 'anon',
    });
    expect(f.mock.calls[0]?.[0]).toBe('https://cache.test/config.json');
  });
  it('rejects a missing or malformed config', async () => {
    await expect(
      fetchServerConfig('https://x', (async () => json({}, 404)) as never),
    ).rejects.toThrow();
    await expect(
      fetchServerConfig('https://x', (async () => json({ apiUrl: 'a' })) as never),
    ).rejects.toThrow();
  });
});

describe('signIn', () => {
  it('posts the hidden identity and the derived secret with the anon key', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const f = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, ...(init ? { init } : {}) });
      if (url.endsWith('/config.json')) return json(CONFIG);
      return json({
        access_token: 'a',
        refresh_token: 'r',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: 'u',
          aud: 'authenticated',
          app_metadata: {},
          user_metadata: {},
          created_at: '',
        },
      });
    };
    const r = await signIn('https://cache.test', 'pw', { fetch: f as never, storage: memory() });
    expect(r.ok).toBe(true);
    const token = calls.find((c) => c.url.includes('/auth/v1/token'));
    expect(token?.url).toBe('https://api.test/auth/v1/token?grant_type=password');
    expect(JSON.parse(String(token?.init?.body))).toMatchObject({
      email: 'owner@cache.invalid',
      password: authSecretFor('pw'),
    });
    expect(new Headers(token?.init?.headers).get('apikey')).toBe('anon');
  });

  it('reports a wrong password', async () => {
    const f = async (input: RequestInfo | URL) =>
      String(input).endsWith('/config.json')
        ? json(CONFIG)
        : json(
            { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
            400,
          );
    const r = await signIn('https://cache.test', 'nope', { fetch: f as never, storage: memory() });
    expect(r).toEqual({ ok: false, reason: 'wrong-password' });
  });

  it('keeps the server config only after the password was accepted', async () => {
    const f = async (input: RequestInfo | URL) =>
      String(input).endsWith('/config.json')
        ? json(CONFIG)
        : json({ code: 400, error_code: 'invalid_credentials', msg: 'no' }, 400);
    const s = memory();
    await signIn('https://other.test', 'nope', { fetch: f as never, storage: s });
    expect(s.getItem('cache-server-config')).toBeNull();
  });

  it('reports an unreachable server', async () => {
    const f = async () => {
      throw new TypeError('network');
    };
    const r = await signIn('https://cache.test', 'pw', { fetch: f as never, storage: memory() });
    expect(r).toEqual({ ok: false, reason: 'unreachable' });
  });
});
