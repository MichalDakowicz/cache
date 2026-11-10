import { describe, expect, it } from 'vitest';
import { signIn } from '../src/auth';
import { authSecretFor } from '../src/authSecret';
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

const session = {
  access_token: 'a',
  refresh_token: 'r',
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
};

/** A GoTrue that holds one password, like the real one, and records what it was sent. */
function fakeGoTrue(stored: string, answer?: (() => Response) | undefined) {
  const attempts: string[] = [];
  const state = { answer };
  const f = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/config.json')) return json({ apiUrl: 'https://api.test', anonKey: 'anon' });
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.includes('/token')) {
      attempts.push(body.password);
      if (state.answer) return state.answer();
      if (body.password === stored) return json(session);
      return json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid' }, 400);
    }
    if (url.includes('/logout')) return new Response(null, { status: 204 });
    return json({}, 404);
  };
  return { f, attempts, state };
}

const open = (f: unknown) => ({ fetch: f as never, storage: memory() });

describe('sign-in with the derived secret only', () => {
  it('sends the derived secret and nothing else', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const r = await signIn('https://cache.test', 'fake-pass', open(g.f));
    expect(r.ok).toBe(true);
    expect(g.attempts).toEqual([authSecretFor('fake-pass')]);
  });

  it('never sends the raw password, even for a wrong one, and tries once', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const r = await signIn('https://cache.test', 'fake-wrong', open(g.f));
    expect(r).toEqual({ ok: false, reason: 'wrong-password' });
    expect(g.attempts).toEqual([authSecretFor('fake-wrong')]);
  });

  it('reports a rate limit as its own result', async () => {
    const g = fakeGoTrue('x', () =>
      json({ code: 429, error_code: 'over_request_rate_limit', msg: 'slow down' }, 429),
    );
    const r = await signIn('https://cache.test', 'fake-pass', open(g.f));
    expect(r).toEqual({ ok: false, reason: 'rate-limited' });
    expect(g.attempts).toHaveLength(1);
  });

  it('maps a dropped connection to unreachable', async () => {
    const f = async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/config.json')) {
        return json({ apiUrl: 'https://api.test', anonKey: 'anon' });
      }
      throw new TypeError('Failed to fetch');
    };
    const r = await signIn('https://cache.test', 'fake-pass', open(f));
    expect(r).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('rethrows an unexpected answer (403) instead of calling it unreachable', async () => {
    const g = fakeGoTrue('x', () => json({ code: 403, msg: 'forbidden' }, 403));
    await expect(signIn('https://cache.test', 'fake-pass', open(g.f))).rejects.toBeDefined();
  });

  it('reuses the given client for a re-sign-in', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const first = await signIn('https://cache.test', 'fake-pass', open(g.f));
    if (!first.ok) throw new Error('sign-in failed');
    const again = await signIn('https://cache.test', 'fake-pass', { reuse: first.client });
    expect(again.ok && again.client).toBe(first.client);
  });
});

describe('re-auth with the derived secret', () => {
  async function signedIn(g: ReturnType<typeof fakeGoTrue>) {
    const r = await signIn('https://cache.test', 'fake-pass', open(g.f));
    if (!r.ok) throw new Error('sign-in failed');
    g.attempts.length = 0;
    return r.client;
  }

  it('sends only the derived secret', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const client = await signedIn(g);
    await expect(confirmPassword(client, 'fake-pass')).resolves.toBe('ok');
    expect(g.attempts).toEqual([authSecretFor('fake-pass')]);
  });

  it('rejects a wrong password without sending it raw', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const client = await signedIn(g);
    await expect(confirmPassword(client, 'fake-wrong')).resolves.toBe('wrong-password');
    expect(g.attempts).toEqual([authSecretFor('fake-wrong')]);
  });

  it('reports a rate limit', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const client = await signedIn(g);
    g.state.answer = () => json({ code: 429, msg: 'slow down' }, 429);
    await expect(confirmPassword(client, 'fake-pass')).resolves.toBe('rate-limited');
  });

  it('rethrows an unexpected failure', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const client = await signedIn(g);
    g.state.answer = () => json({ code: 403, msg: 'forbidden' }, 403);
    await expect(confirmPassword(client, 'fake-pass')).rejects.toBeDefined();
  });
});
