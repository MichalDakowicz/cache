import { describe, expect, it, vi } from 'vitest';
import { onSignedOut, restoreSession } from '../src/auth';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const CONFIG = { apiUrl: 'https://api.test/', anonKey: 'anon' };
const SERVER = 'https://cache.test';
const FAR = Math.floor(Date.now() / 1000) + 3600;
const SESSION = {
  access_token: 'a.b.c',
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 3600,
  user: { id: 'u', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
};

function storage(kept: 'valid' | 'expired' | 'none', config = true) {
  const map = new Map<string, string>();
  if (kept !== 'none') {
    map.set(
      'cache-session',
      JSON.stringify({ ...SESSION, expires_at: kept === 'valid' ? FAR : 1 }),
    );
  }
  if (config) map.set('cache-server-config', JSON.stringify({ server: SERVER, ...CONFIG }));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const down = (async () => {
  throw new TypeError('failed to fetch');
}) as typeof globalThis.fetch;

const serverUp = (refresh: Response) =>
  (async (input: RequestInfo | URL) =>
    String(input).endsWith('/config.json') ? json(CONFIG) : refresh) as typeof globalThis.fetch;

describe('restoreSession without a network', () => {
  it('opens from a kept session and the config last served (no way to ask)', async () => {
    const result = await restoreSession(SERVER, {
      fetch: down,
      settleMs: 50,
      storage: storage('expired'),
    });
    expect(result).toMatchObject({ offline: true });
    expect(result.client).not.toBeNull();
  });

  it('opens when the server answers config but not the refresh', async () => {
    const fetch = serverUp(json({ message: 'down' }, 503));
    const result = await restoreSession(SERVER, {
      fetch,
      settleMs: 50,
      storage: storage('expired'),
    });
    expect(result).toMatchObject({ offline: true });
  });

  it('opens offline on a session that is still valid', async () => {
    const result = await restoreSession(SERVER, {
      fetch: down,
      settleMs: 50,
      storage: storage('valid'),
    });
    expect(result).toMatchObject({ offline: true });
  });

  it('shows sign-in when no config was ever kept for this server', async () => {
    const result = await restoreSession(SERVER, {
      fetch: down,
      storage: storage('expired', false),
    });
    expect(result).toEqual({ client: null, reason: 'unreachable' });
  });

  it('shows sign-in when the kept config belongs to another server', async () => {
    const other = storage('expired');
    other.map.set(
      'cache-server-config',
      JSON.stringify({ server: 'https://else.test', ...CONFIG }),
    );
    const result = await restoreSession(SERVER, { fetch: down, settleMs: 50, storage: other });
    expect(result).toEqual({ client: null, reason: 'unreachable' });
  });

  it('shows sign-in when nothing was kept, even with a config', async () => {
    const result = await restoreSession(SERVER, {
      fetch: down,
      settleMs: 50,
      storage: storage('none'),
    });
    expect(result).toEqual({ client: null, reason: 'unreachable' });
  });

  it('still reports a refused session as refused, and none as none', async () => {
    const refused = serverUp(
      json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400),
    );
    expect(
      await restoreSession(SERVER, { fetch: refused, settleMs: 50, storage: storage('expired') }),
    ).toEqual({
      client: null,
      reason: 'refused',
    });
    expect(
      await restoreSession(SERVER, { fetch: serverUp(json({})), storage: storage('none') }),
    ).toEqual({ client: null, reason: 'none' });
  });

  it('remembers the config an online start was served', async () => {
    const s = storage('none', false);
    await restoreSession(SERVER, { fetch: serverUp(json({})), storage: s });
    expect(JSON.parse(s.map.get('cache-server-config') ?? '')).toEqual({
      server: SERVER,
      apiUrl: 'https://api.test',
      anonKey: 'anon',
    });
  });
});

describe('a refusal that arrives after the start stopped waiting', () => {
  it('still ends the session it opened offline, so the app wipes', async () => {
    const slowRefusal = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/config.json')) return json(CONFIG);
      await new Promise((resolve) => setTimeout(resolve, 150));
      return json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400);
    }) as typeof globalThis.fetch;
    const result = await restoreSession(SERVER, {
      fetch: slowRefusal,
      settleMs: 30,
      storage: storage('expired'),
    });
    expect(result).toMatchObject({ offline: true });
    if (!result.client) throw new Error('did not open');
    const signedOut = vi.fn();
    onSignedOut(result.client, signedOut);
    await vi.waitFor(() => expect(signedOut).toHaveBeenCalledOnce(), { timeout: 3000 });
  });
});
