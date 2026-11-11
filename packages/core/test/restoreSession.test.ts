import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { restoreSession } from '../src/auth';
import { classifyRestoreError } from '../src/authRefusal';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const CONFIG = { apiUrl: 'https://api.test/', anonKey: 'anon' };

function storageWithExpiredSession() {
  const map = new Map<string, string>();
  map.set(
    'cache-session',
    JSON.stringify({
      access_token: 'old',
      refresh_token: 'gone',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 1,
      user: { id: 'u', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
    }),
  );
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('classifyRestoreError', () => {
  it('calls a 4xx from the auth server a refusal', () => {
    expect(
      classifyRestoreError(new AuthApiError('not found', 400, 'refresh_token_not_found')),
    ).toBe('refused');
    expect(classifyRestoreError(new AuthApiError('no session', 403, 'session_not_found'))).toBe(
      'refused',
    );
  });

  it('keeps everything on a network error, a server fault or a rate limit', () => {
    expect(classifyRestoreError(new AuthRetryableFetchError('offline', 0))).toBe('unreachable');
    expect(classifyRestoreError(new AuthApiError('down', 503, undefined))).toBe('unreachable');
    expect(
      classifyRestoreError(new AuthApiError('slow down', 429, 'over_request_rate_limit')),
    ).toBe('unreachable');
    expect(classifyRestoreError(new TypeError('failed to fetch'))).toBe('unreachable');
  });
});

describe('restoreSession', () => {
  it('reports a refused session when the server says the refresh token is unknown', async () => {
    const fetch = (async (input: RequestInfo | URL) =>
      String(input).endsWith('/config.json')
        ? json(CONFIG)
        : json(
            { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' },
            400,
          )) as typeof globalThis.fetch;
    const result = await restoreSession('https://cache.test', {
      fetch,
      storage: storageWithExpiredSession(),
    });
    expect(result).toEqual({ client: null, reason: 'refused' });
  });

  it('reports unreachable when the server cannot be asked', async () => {
    const fetch = (async () => {
      throw new TypeError('failed to fetch');
    }) as typeof globalThis.fetch;
    const result = await restoreSession('https://cache.test', {
      fetch,
      storage: storageWithExpiredSession(),
    });
    expect(result).toEqual({ client: null, reason: 'unreachable' });
  });

  it('reports none when nothing was kept', async () => {
    const empty = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    const fetch = (async () => json(CONFIG)) as typeof globalThis.fetch;
    expect(await restoreSession('https://cache.test', { fetch, storage: empty })).toEqual({
      client: null,
      reason: 'none',
    });
  });
});
