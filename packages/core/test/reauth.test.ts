import { describe, expect, it } from 'vitest';
import { onSignedOut, signIn } from '../src/auth';
import { confirmPassword } from '../src/devices';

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

const session = (token: string) => ({
  access_token: token,
  refresh_token: `r-${token}`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id: 'u',
    aud: 'authenticated',
    email: 'owner@cache.invalid',
    app_metadata: {},
    user_metadata: {},
    created_at: '',
  },
});

function fakeServer(logoutStatus = 204) {
  const calls: { url: string; auth: string | null }[] = [];
  let n = 0;
  const f = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/config.json')) return json({ apiUrl: 'https://api.test', anonKey: 'anon' });
    calls.push({ url, auth: new Headers(init?.headers).get('authorization') });
    if (url.includes('/logout')) return new Response(null, { status: logoutStatus });
    return json(session(`token-${++n}`));
  };
  return { f, calls };
}

describe('confirmPassword', () => {
  it('ends the session it replaced, using the old access token', async () => {
    const { f, calls } = fakeServer();
    const r = await signIn('https://cache.test', 'pw', { fetch: f as never, storage: memory() });
    if (!r.ok) throw new Error('sign-in failed');
    await expect(confirmPassword(r.client, 'pw')).resolves.toBe('ok');
    const logout = calls.find((c) => c.url.includes('/logout'));
    expect(logout?.url).toBe('https://api.test/auth/v1/logout?scope=local');
    expect(logout?.auth).toBe('Bearer token-1');
  });

  it('stays ok when the revoke fails', async () => {
    const { f } = fakeServer(500);
    const r = await signIn('https://cache.test', 'pw', { fetch: f as never, storage: memory() });
    if (!r.ok) throw new Error('sign-in failed');
    await expect(confirmPassword(r.client, 'pw')).resolves.toBe('ok');
  });
});

describe('onSignedOut', () => {
  it('fires when the session ends and not after unsubscribing', async () => {
    const { f } = fakeServer();
    const r = await signIn('https://cache.test', 'pw', { fetch: f as never, storage: memory() });
    if (!r.ok) throw new Error('sign-in failed');
    let count = 0;
    const stop = onSignedOut(r.client, () => count++);
    await r.client.auth.signOut({ scope: 'local' });
    expect(count).toBe(1);
    stop();
    await r.client.auth.signOut({ scope: 'local' });
    expect(count).toBe(1);
  });
});
