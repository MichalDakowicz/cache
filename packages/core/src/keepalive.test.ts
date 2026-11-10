import { beforeEach, describe, expect, it, vi } from 'vitest';

let session: ((e: string, s: { access_token: string } | null) => void) | undefined;
const client = {
  auth: { onAuthStateChange: (cb: typeof session) => void (session = cb) },
  rest: { url: 'https://api.test/rest/v1', headers: new Headers({ apikey: 'anon' }) },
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
