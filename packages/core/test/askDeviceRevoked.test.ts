import { describe, expect, it } from 'vitest';
import { askDeviceRevoked } from '../src/auth';

const SERVER = 'https://cache.test';
const storage = () => {
  const map = new Map<string, string>([
    [
      'cache-server-config',
      JSON.stringify({ server: SERVER, apiUrl: 'https://api.test', anonKey: 'anon' }),
    ],
  ]);
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

const answer = (body: unknown, status = 200) =>
  (async (url: RequestInfo | URL, init?: RequestInit) => {
    expect(String(url)).toContain('/rest/v1/rpc/device_revoked');
    expect(JSON.parse(String(init?.body))).toEqual({ p_device: 'dev' });
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

describe('askDeviceRevoked', () => {
  it('passes the server answer through', async () => {
    expect(await askDeviceRevoked(SERVER, 'dev', { storage: storage(), fetch: answer(true) })).toBe(
      true,
    );
    expect(
      await askDeviceRevoked(SERVER, 'dev', { storage: storage(), fetch: answer(false) }),
    ).toBe(false);
  });

  it('is no answer for an error, an odd body or a dead network', async () => {
    const opts = (f: typeof fetch) => ({ storage: storage(), fetch: f });
    expect(await askDeviceRevoked(SERVER, 'dev', opts(answer({ message: 'x' }, 404)))).toBeNull();
    expect(await askDeviceRevoked(SERVER, 'dev', opts(answer('yes')))).toBeNull();
    const down = (async () => {
      throw new TypeError('offline');
    }) as typeof fetch;
    expect(await askDeviceRevoked(SERVER, 'dev', opts(down))).toBeNull();
  });
});
