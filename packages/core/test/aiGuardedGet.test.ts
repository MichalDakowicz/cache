import { describe, expect, it } from 'vitest';
import { guardedGetWith, type GuardDeps } from '../../../supabase/functions/_shared/guardedFetch';
import {
  isBlockedHostname,
  isBlockedIp,
  parseHttpUrl,
} from '../../../supabase/functions/_shared/ssrf';

describe('guardedGetWith', () => {
  type Reply = { status?: number; location?: string; type?: string; body?: Uint8Array };
  const text = (s: string) => new TextEncoder().encode(s);
  const setup = (replies: Record<string, Reply>, dns: Record<string, string[]> = {}) => {
    const log: string[] = [];
    const resolves: Record<string, number> = {};
    const deps: GuardDeps = {
      fetch: async (url) => {
        log.push(url.href);
        const r = replies[url.href] ?? { status: 404 };
        const headers = new Headers({ 'content-type': r.type ?? 'text/html' });
        if (r.location) headers.set('location', r.location);
        return new Response((r.body ?? text('hello')) as BodyInit, {
          status: r.status ?? 200,
          headers,
        });
      },
      resolveDns: async (host, type) => {
        resolves[host] = (resolves[host] ?? 0) + 1;
        return type === 'A' ? (dns[host] ?? ['93.184.216.34']) : [];
      },
      isBlockedHostname,
      isBlockedIp,
      parseHttpUrl,
    };
    return { deps, log, resolves };
  };
  const opts = {
    ms: 2000,
    maxBytes: 10,
    userAgent: 'fake',
    accept: '*/*',
    wants: (t: string) => /^text\//.test(t),
  };
  const start = new URL('https://example.test/a');

  it('returns a page of a wanted type, cut at the byte cap', async () => {
    const { deps } = setup({ [start.href]: { body: text('0123456789ABCDEF') } });
    const page = await guardedGetWith(start, opts, deps);
    expect(new TextDecoder().decode(page!.bytes)).toBe('0123456789');
  });

  it('gives empty bytes for an unwanted content type', async () => {
    const { deps } = setup({ [start.href]: { type: 'application/pdf' } });
    const page = await guardedGetWith(start, opts, deps);
    expect(page).toMatchObject({ type: 'application/pdf' });
    expect(page!.bytes).toHaveLength(0);
  });

  it('follows three redirects and refuses a fourth', async () => {
    const hop = (n: number) => `https://example.test/${n}`;
    const chain = (len: number) =>
      Object.fromEntries(
        Array.from({ length: len }, (_, i) => [
          i === 0 ? start.href : hop(i),
          i === len - 1 ? {} : { status: 302, location: hop(i + 1) },
        ]),
      );
    expect(await guardedGetWith(start, opts, setup(chain(4)).deps)).not.toBeNull();
    expect(await guardedGetWith(start, opts, setup(chain(5)).deps)).toBeNull();
  });

  it('refuses a redirect to a private host, another port, a credentialed or non-http address', async () => {
    for (const location of [
      'http://127.0.0.1/',
      'https://internal.example.test:8443/',
      'https://user:pw@example.test/',
      'ftp://example.test/',
      'http://localhost/',
    ]) {
      const { deps, log } = setup({ [start.href]: { status: 301, location } });
      expect(await guardedGetWith(start, opts, deps), location).toBeNull();
      expect(log).toEqual([start.href]);
    }
  });

  it('refuses a host that resolves to a private address, before any request', async () => {
    const { deps, log } = setup({}, { 'example.test': ['10.0.0.5'] });
    expect(await guardedGetWith(start, opts, deps)).toBeNull();
    expect(log).toEqual([]);
  });

  it('discards the answer when the host now points somewhere private', async () => {
    const { deps } = setup({ [start.href]: {} });
    let calls = 0;
    deps.resolveDns = async (_h, type) => {
      if (type !== 'A') return [];
      return ++calls > 1 ? ['192.168.0.9'] : ['93.184.216.34'];
    };
    expect(await guardedGetWith(start, opts, deps)).toBeNull();
  });

  it('is null for an error status', async () => {
    const { deps } = setup({ [start.href]: { status: 500 } });
    expect(await guardedGetWith(start, opts, deps)).toBeNull();
  });
});
