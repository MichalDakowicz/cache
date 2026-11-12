import { describe, expect, it } from 'vitest';
import { restoreSession } from '../src/auth';
import { DEFAULT_POLICY, openGate, type DevicePolicy } from '../src/devices';

const SERVER = 'https://cache.test';
const CONFIG = { server: SERVER, apiUrl: 'https://api.test', anonKey: 'anon' };
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 11, 12);

const session = JSON.stringify({
  access_token: 'a.b.c',
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 1,
  user: { id: 'u', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
});

const store = (kept: boolean) => {
  const map = new Map<string, string>([['cache-server-config', JSON.stringify(CONFIG)]]);
  if (kept) map.set('cache-session', session);
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Server = 'unreachable' | 'refuses' | 'answers';
const fetchFor = (server: Server): typeof fetch =>
  (async (input: RequestInfo | URL) => {
    if (server === 'unreachable') throw new TypeError('failed to fetch');
    if (String(input).endsWith('/config.json')) {
      return json({ apiUrl: 'https://api.test', anonKey: 'anon' });
    }
    return json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400);
  }) as typeof fetch;

const policy = (open: DevicePolicy['open']): DevicePolicy => ({
  ...DEFAULT_POLICY,
  open,
  secrets: 'password',
  passwordIntervalDays: 14,
});

describe('opening Cache from a kept session', () => {
  const cases: [Server, boolean, 'opens offline' | 'refused' | 'none' | 'sign-in'][] = [
    ['unreachable', true, 'opens offline'],
    ['unreachable', false, 'sign-in'],
    ['refuses', true, 'refused'],
    ['answers', false, 'none'],
  ];

  it.each(cases)('server %s, session kept %s: %s', async (server, kept, expected) => {
    const result = await restoreSession(SERVER, {
      fetch: fetchFor(server),
      storage: store(kept),
      settleMs: 50,
    });
    if (expected === 'opens offline') expect(result).toMatchObject({ offline: true });
    else if (expected === 'sign-in') expect(result).toMatchObject({ reason: 'unreachable' });
    else expect(result).toMatchObject({ client: null, reason: expected });
  });

  it.each([
    ['none', { locked: false }],
    ['password', { locked: true, method: 'password', reask: false }],
    ['biometric', { locked: true, method: 'biometric', reask: false }],
  ] as const)('an offline open under the %s policy', (open, gate) => {
    const lastPasswordAt = NOW - DAY;
    expect(openGate({ policy: policy(open), lastPasswordAt, openDays: [], now: NOW })).toEqual(
      gate,
    );
  });

  it('asks for the password offline too once the interval has passed', () => {
    expect(
      openGate({ policy: policy('none'), lastPasswordAt: NOW - 20 * DAY, openDays: [], now: NOW }),
    ).toEqual({ locked: true, method: 'password', reask: true });
  });
});
