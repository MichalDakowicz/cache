import { createClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let session: ((e: string, s: { access_token: string } | null) => void) | undefined;
const client = {
  auth: { onAuthStateChange: (cb: typeof session) => void (session = cb) },
  rest: { url: 'https://api.test/rest/v1', headers: new Headers() },
  supabaseKey: 'anon',
};
vi.mock('./auth', () => ({ getClient: () => client }));

import { sendKeepalive } from './keepalive';

describe('sendKeepalive', () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('does nothing until a session token is known', () => {
    expect(sendKeepalive('DELETE', 'notes', 'n1')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a keepalive PATCH with the token and the body', () => {
    session?.('SIGNED_IN', { access_token: 'jwt' });
    expect(sendKeepalive('PATCH', 'docs', 'd 1', { body: 'x' })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/rest/v1/docs?id=eq.d%201');
    expect(init).toMatchObject({ method: 'PATCH', keepalive: true, body: '{"body":"x"}' });
    const headers = init.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer jwt');
    expect(headers.get('apikey')).toBe('anon');
  });
});

describe('the supabase client', () => {
  it('still has what the leaving request is built from, and no apikey of its own', () => {
    const real = createClient('https://api.test', 'anon') as unknown as {
      supabaseKey: string;
      rest: { url: string; headers: Headers };
    };
    expect(real.supabaseKey).toBe('anon');
    expect(real.rest.url).toBe('https://api.test/rest/v1');
    expect(new Headers(real.rest.headers).has('apikey')).toBe(false);
  });
});

describe('deleteVaultItemOnLeave', () => {
  it('sends a keepalive DELETE for the vault item', async () => {
    session?.('SIGNED_IN', { access_token: 'jwt' });
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchMock);
    const { deleteVaultItemOnLeave } = await import('./secrets/vault');
    expect(deleteVaultItemOnLeave('v1')).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/rest/v1/vault_items?id=eq.v1');
    expect(init).toMatchObject({ method: 'DELETE', keepalive: true });
  });
});
