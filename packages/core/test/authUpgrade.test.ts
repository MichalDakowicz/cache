import { describe, expect, it } from 'vitest';
import { signIn } from '../src/auth';
import { authSecretFor, signInWithSecret } from '../src/authSecret';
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
function fakeGoTrue(stored: string, opts: { failUpdate?: boolean } = {}) {
  const attempts: string[] = [];
  const state = { stored };
  const f = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/config.json')) return json({ apiUrl: 'https://api.test', anonKey: 'anon' });
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.includes('/token')) {
      attempts.push(body.password);
      if (body.password === state.stored) return json(session);
      return json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid' }, 400);
    }
    if (url.includes('/logout')) return new Response(null, { status: 204 });
    if (url.endsWith('/auth/v1/user') && init?.method === 'PUT') {
      if (opts.failUpdate) return json({ msg: 'down' }, 500);
      state.stored = body.password;
      return json(session.user);
    }
    return json({}, 404);
  };
  return { f, attempts, state };
}

const open = (f: unknown) => ({ fetch: f as never, storage: memory() });

describe('sign-in with the derived secret', () => {
  it('sends only the derived secret when the server already has it', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const r = await signIn('https://cache.test', 'fake-pass', open(g.f));
    expect(r.ok).toBe(true);
    expect(g.attempts).toEqual([authSecretFor('fake-pass')]);
  });

  it('upgrades an owner still on the raw password, then goes derived-only', async () => {
    const g = fakeGoTrue('fake-pass');
    expect((await signIn('https://cache.test', 'fake-pass', open(g.f))).ok).toBe(true);
    expect(g.attempts).toEqual([authSecretFor('fake-pass'), 'fake-pass']);
    expect(g.state.stored).toBe(authSecretFor('fake-pass'));

    g.attempts.length = 0;
    expect((await signIn('https://cache.test', 'fake-pass', open(g.f))).ok).toBe(true);
    expect(g.attempts).toEqual([authSecretFor('fake-pass')]);
  });

  it('still signs in when the upgrade fails, and retries next time', async () => {
    const g = fakeGoTrue('fake-pass', { failUpdate: true });
    expect((await signIn('https://cache.test', 'fake-pass', open(g.f))).ok).toBe(true);
    expect(g.state.stored).toBe('fake-pass');
    g.attempts.length = 0;
    expect((await signIn('https://cache.test', 'fake-pass', open(g.f))).ok).toBe(true);
    expect(g.attempts).toEqual([authSecretFor('fake-pass'), 'fake-pass']);
  });

  it('treats an error returned by updateUser like a thrown one', async () => {
    const calls: string[] = [];
    const client = {
      auth: {
        signInWithPassword: async ({ password }: { password: string }) => {
          calls.push(password);
          return password === 'fake-pass'
            ? { data: {}, error: null }
            : {
                data: {},
                error: Object.assign(new Error('Invalid'), {
                  __isAuthError: true,
                  name: 'AuthApiError',
                  status: 400,
                }),
              };
        },
        updateUser: async () => ({ data: {}, error: new Error('down') }),
      },
    };
    await expect(
      signInWithSecret(client as never, 'owner@cache.invalid', 'fake-pass'),
    ).resolves.toBe('ok');
    await expect(
      signInWithSecret(client as never, 'owner@cache.invalid', 'fake-pass'),
    ).resolves.toBe('ok');
    expect(calls).toEqual([
      authSecretFor('fake-pass'),
      'fake-pass',
      authSecretFor('fake-pass'),
      'fake-pass',
    ]);
  });

  it('reports a wrong password after trying derived then raw', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const r = await signIn('https://cache.test', 'fake-wrong', open(g.f));
    expect(r).toEqual({ ok: false, reason: 'wrong-password' });
    expect(g.attempts).toEqual([authSecretFor('fake-wrong'), 'fake-wrong']);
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

  it('upgrades a raw-password owner on unlock', async () => {
    const g = fakeGoTrue('fake-pass');
    const client = await signedIn(g);
    g.state.stored = 'fake-pass';
    await expect(confirmPassword(client, 'fake-pass')).resolves.toBe('ok');
    expect(g.attempts).toEqual([authSecretFor('fake-pass'), 'fake-pass']);
    expect(g.state.stored).toBe(authSecretFor('fake-pass'));
  });

  it('rejects a wrong password', async () => {
    const g = fakeGoTrue(authSecretFor('fake-pass'));
    const client = await signedIn(g);
    await expect(confirmPassword(client, 'fake-wrong')).resolves.toBe('wrong-password');
  });
});
