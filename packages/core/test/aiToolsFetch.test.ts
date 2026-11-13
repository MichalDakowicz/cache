import { describe, expect, it } from 'vitest';
import {
  isOwnerBlockedHost,
  isOwnerBlockedIp,
  parseOwnerUrl,
  sameOrigin,
} from '../../../supabase/functions/_shared/ownerAddr';
import {
  OwnerFetchError,
  ownerFetchWith,
  type OwnerFetchDeps,
} from '../../../supabase/functions/_shared/ownerFetchCore';

describe('the owner address policy', () => {
  it('allows the LAN and the web', () => {
    for (const ip of [
      '192.168.1.5',
      '10.0.0.5',
      '172.16.4.1',
      '100.64.0.9',
      '8.8.8.8',
      'fd00::1',
    ]) {
      expect(isOwnerBlockedIp(ip), ip).toBe(false);
    }
    expect(isOwnerBlockedHost('homeserver.lan')).toBe(false);
    expect(isOwnerBlockedHost('192.168.100.6')).toBe(false);
    expect(isOwnerBlockedHost('mcp.example.com')).toBe(false);
  });

  it('refuses loopback, 0.0.0.0, link-local, multicast and reserved addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '127.9.9.9',
      '0.0.0.0',
      '0.1.2.3',
      '169.254.169.254',
      '224.0.0.1',
      '239.1.1.1',
      '255.255.255.255',
      '::',
      '::1',
      'fe80::1',
      'febf::1',
      'ff02::1',
      'not an ip',
    ]) {
      expect(isOwnerBlockedIp(ip), ip).toBe(true);
    }
  });

  it('judges the IPv4 forms inside IPv6 as the IPv4 address', () => {
    for (const ip of [
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:169.254.169.254',
      '::ffff:a9fe:a9fe',
      '::127.0.0.1',
      '64:ff9b::7f00:1',
      '2002:7f00:1::',
      '[::ffff:127.0.0.1]',
    ]) {
      expect(isOwnerBlockedIp(ip), ip).toBe(true);
    }
    expect(isOwnerBlockedIp('::ffff:192.168.1.1')).toBe(false);
    expect(isOwnerBlockedIp('::ffff:c0a8:101')).toBe(false);
  });

  it('refuses localhost and the metadata names, with or without a trailing dot', () => {
    for (const h of [
      'localhost',
      'LOCALHOST.',
      'a.localhost',
      'metadata',
      'metadata.google.internal',
      'metadata.google.internal.',
      'instance-data',
      '169.254.169.254',
      '[::1]',
      '[fe80::1]',
    ]) {
      expect(isOwnerBlockedHost(h), h).toBe(true);
    }
  });

  it('sees through the odd spellings the URL parser normalises', () => {
    for (const raw of [
      'http://0x7f.1/',
      'http://2130706433/',
      'http://127.1/',
      'http://[::ffff:7f00:1]/',
    ]) {
      const u = parseOwnerUrl(raw);
      expect(u, raw).not.toBeNull();
      expect(isOwnerBlockedHost(u!.hostname), raw).toBe(true);
    }
  });

  it('takes http and https at any port, without credentials', () => {
    expect(parseOwnerUrl('http://192.168.100.6:8931/mcp')).not.toBeNull();
    expect(parseOwnerUrl('https://example.com:8443/x')).not.toBeNull();
    for (const raw of [
      'ftp://x.test/',
      'file:///etc/passwd',
      'http://u:p@x.test/',
      'x',
      '',
      5,
      null,
    ]) {
      expect(parseOwnerUrl(raw), String(raw)).toBeNull();
    }
    expect(parseOwnerUrl(`http://x.test/${'a'.repeat(2100)}`)).toBeNull();
  });

  it('compares scheme, host and port', () => {
    const u = (s: string) => new URL(s);
    expect(sameOrigin(u('http://a.lan:80/x'), u('http://a.lan/y'))).toBe(true);
    expect(sameOrigin(u('http://a.lan/x'), u('https://a.lan/x'))).toBe(false);
    expect(sameOrigin(u('http://a.lan/x'), u('http://b.lan/x'))).toBe(false);
    expect(sameOrigin(u('http://a.lan:81/x'), u('http://a.lan:82/x'))).toBe(false);
  });
});

type Route = (url: URL, init: RequestInit) => Response;

function deps(
  route: Route,
  dns: Record<string, string[]> = {},
): OwnerFetchDeps & { seen: string[] } {
  const seen: string[] = [];
  return {
    seen,
    fetch: async (url, init) => {
      seen.push(url.href);
      return route(url, init);
    },
    resolveDns: async (host, type) => (type === 'A' ? (dns[host] ?? []) : []),
    isBlockedHost: isOwnerBlockedHost,
    isBlockedIp: isOwnerBlockedIp,
    parseUrl: parseOwnerUrl,
    sameOrigin,
  };
}
const ok = (body = 'ok') => new Response(body, { status: 200 });
const redirect = (to: string, status = 302) =>
  new Response(null, { status, headers: { location: to } });
const code = async (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e: unknown) => (e instanceof OwnerFetchError ? e.code : 'other'),
  );

describe('ownerFetchWith', () => {
  it('reaches a LAN address, by name or by number', async () => {
    const d = deps(() => ok('hi'), { 'nas.lan': ['10.0.0.5'] });
    const a = await ownerFetchWith(new URL('http://nas.lan:8931/mcp'), {}, d);
    expect(await a.text()).toBe('hi');
    const b = await ownerFetchWith(new URL('http://192.168.100.6:8931/mcp'), {}, d);
    expect(b.status).toBe(200);
  });

  it('refuses a name that points at loopback, link-local or a mapped form, before any request', async () => {
    for (const ip of ['127.0.0.1', '169.254.169.254', '0.0.0.0', '224.0.0.1']) {
      const d = deps(() => ok(), { 'evil.test': [ip] });
      expect(await code(ownerFetchWith(new URL('http://evil.test/'), {}, d)), ip).toBe('blocked');
      expect(d.seen).toEqual([]);
    }
    const d = deps(() => ok(), { 'mixed.test': ['10.0.0.5', '127.0.0.1'] });
    expect(await code(ownerFetchWith(new URL('http://mixed.test/'), {}, d))).toBe('blocked');
  });

  it('refuses literals and metadata names', async () => {
    for (const raw of [
      'http://127.0.0.1:8080/',
      'http://localhost/',
      'http://[::1]/',
      'http://[::ffff:169.254.169.254]/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://169.254.169.254/latest/meta-data/',
    ]) {
      const d = deps(() => ok());
      expect(await code(ownerFetchWith(new URL(raw), {}, d)), raw).toBe('blocked');
      expect(d.seen).toEqual([]);
    }
  });

  it('refuses credentials in the address and a scheme that is not http', async () => {
    const d = deps(() => ok());
    expect(await code(ownerFetchWith(new URL('http://u:p@192.168.1.2/'), {}, d))).toBe('blocked');
    expect(await code(ownerFetchWith(new URL('ftp://192.168.1.2/'), {}, d))).toBe('blocked');
  });

  it('says unreachable for a name that does not resolve and for a failed fetch', async () => {
    expect(
      await code(
        ownerFetchWith(
          new URL('http://nowhere.lan/'),
          {},
          deps(() => ok()),
        ),
      ),
    ).toBe('unreachable');
    const down = deps(
      () => {
        throw new TypeError('connection refused');
      },
      { 'nas.lan': ['10.0.0.5'] },
    );
    expect(await code(ownerFetchWith(new URL('http://nas.lan/'), {}, down))).toBe('unreachable');
  });

  it('follows a redirect that stays on the same scheme, host and port', async () => {
    const d = deps((url) => (url.pathname === '/old' ? redirect('/new') : ok(url.pathname)), {
      'nas.lan': ['10.0.0.5'],
    });
    const res = await ownerFetchWith(new URL('http://nas.lan:8000/old'), {}, d);
    expect(await res.text()).toBe('/new');
    expect(d.seen).toEqual(['http://nas.lan:8000/old', 'http://nas.lan:8000/new']);
  });

  it('refuses a redirect to another host, port or scheme, or to a refused address', async () => {
    for (const to of [
      'http://other.lan/x',
      'http://nas.lan:9000/x',
      'https://nas.lan:8000/x',
      'http://127.0.0.1:8000/x',
      'http://169.254.169.254/x',
    ]) {
      const d = deps(() => redirect(to), { 'nas.lan': ['10.0.0.5'], 'other.lan': ['10.0.0.6'] });
      expect(await code(ownerFetchWith(new URL('http://nas.lan:8000/old'), {}, d)), to).toBe(
        'blocked',
      );
      expect(d.seen).toEqual(['http://nas.lan:8000/old']);
    }
  });

  it('follows at most 3 redirects', async () => {
    const hops = (n: number) =>
      deps(
        (url) => {
          const at = Number(url.pathname.slice(1)) || 0;
          return at < n ? redirect(`/${at + 1}`, 307) : ok('end');
        },
        { 'nas.lan': ['10.0.0.5'] },
      );
    const three = await ownerFetchWith(new URL('http://nas.lan/0'), {}, hops(3));
    expect(await three.text()).toBe('end');
    expect(await code(ownerFetchWith(new URL('http://nas.lan/0'), {}, hops(4)))).toBe('blocked');
  });

  it('repeats a POST with its body on a 307', async () => {
    const bodies: unknown[] = [];
    const d = deps(
      (url, init) => {
        bodies.push(init.body);
        return url.pathname === '/a' ? redirect('/b', 307) : ok();
      },
      { 'nas.lan': ['10.0.0.5'] },
    );
    await ownerFetchWith(new URL('http://nas.lan/a'), { method: 'POST', body: '{"x":1}' }, d);
    expect(bodies).toEqual(['{"x":1}', '{"x":1}']);
  });

  it('throws the answer away when the name now points somewhere refused', async () => {
    const dns: Record<string, string[]> = { 'rebind.test': ['10.0.0.5'] };
    const d = deps(() => {
      dns['rebind.test'] = ['127.0.0.1'];
      return ok('secret');
    }, dns);
    expect(await code(ownerFetchWith(new URL('http://rebind.test/'), {}, d))).toBe('blocked');
  });

  it('cuts the body at the limit', async () => {
    const d = deps(() => ok('x'.repeat(5000)), { 'nas.lan': ['10.0.0.5'] });
    const res = await ownerFetchWith(new URL('http://nas.lan/'), {}, d, 1000);
    expect((await res.text()).length).toBe(1000);
    const whole = await ownerFetchWith(new URL('http://nas.lan/'), {}, d);
    expect((await whole.text()).length).toBe(5000);
  });
});
