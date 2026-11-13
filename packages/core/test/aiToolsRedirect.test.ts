import { describe, expect, it } from 'vitest';
import {
  isOwnerBlockedIp,
  parseOwnerUrl,
  sameOrigin,
} from '../../../supabase/functions/_shared/ownerAddr';
import {
  ownerFetchWith,
  type OwnerFetchDeps,
} from '../../../supabase/functions/_shared/ownerFetchCore';

describe('the metadata addresses outside link-local', () => {
  it('refuses 100.100.100.200 and fd00:ec2::254, also inside IPv6, and not the rest of CGNAT', () => {
    const blocked = [
      '100.100.100.200',
      '::ffff:100.100.100.200',
      '::ffff:6464:64c8',
      '64:ff9b::6464:64c8',
      'fd00:ec2::254',
      'FD00:EC2:0:0:0:0:0:254',
    ];
    for (const ip of blocked) expect(isOwnerBlockedIp(ip), ip).toBe(true);
    for (const ip of ['100.100.100.201', '100.64.0.1', 'fd00:ec2::253', 'fd00:ec2::1']) {
      expect(isOwnerBlockedIp(ip), ip).toBe(false);
    }
  });
});

describe('redirects of a POST', () => {
  type Seen = { method: string; body: unknown; type: string | null; url: string };
  const run = async (status: number) => {
    const seen: Seen[] = [];
    const d: OwnerFetchDeps = {
      fetch: async (url, init) => {
        seen.push({
          method: String(init.method),
          body: init.body ?? null,
          type: new Headers(init.headers).get('content-type'),
          url: url.pathname,
        });
        return url.pathname === '/a'
          ? new Response(null, { status, headers: { location: '/b' } })
          : new Response('ok');
      },
      resolveDns: async () => [],
      isBlockedHost: () => false,
      isBlockedIp: () => false,
      parseUrl: parseOwnerUrl,
      sameOrigin,
    };
    const init = {
      method: 'POST',
      body: '{"x":1}',
      headers: { 'Content-Type': 'application/json' },
    };
    await ownerFetchWith(new URL('http://10.0.0.5/a'), init, d);
    return seen;
  };

  it('goes on as a GET with no body after 301, 302 and 303', async () => {
    for (const status of [301, 302, 303]) {
      const seen = await run(status);
      expect(seen[0]).toMatchObject({ method: 'POST', body: '{"x":1}' });
      expect(seen[1]).toEqual({ method: 'GET', body: null, type: null, url: '/b' });
    }
  });

  it('repeats the POST with its body after 307 and 308', async () => {
    for (const status of [307, 308]) {
      expect((await run(status))[1]).toMatchObject({
        method: 'POST',
        body: '{"x":1}',
        type: 'application/json',
      });
    }
  });
});
