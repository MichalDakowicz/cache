// Address policy for fetching the owner's own MCP servers. Pure, no imports and no Deno APIs, so
// vitest can load it as it is. Unlike ssrf.ts (public internet only) the LAN is allowed here: the
// owner chose the address. Still refused: loopback, 0.0.0.0/8, link-local, multicast and reserved
// ranges, the cloud metadata names and the metadata addresses outside link-local (Alibaba's
// 100.100.100.200, AWS's fd00:ec2::254). 100.64.0.0/10 stays open: it is where Tailscale lives.

const MAX_URL = 2048;
// Hosts that name the platform's metadata service or this machine.
const BLOCKED_NAMES = /^(localhost|metadata|metadata\.google\.internal|metadata\.goog|instance-data|instance-data\.ec2\.internal)$|\.localhost$/;

/** An http(s) URL without credentials, any port; null for anything else. */
export function parseOwnerUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > MAX_URL) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  return u;
}

function v4(s: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

const blockedV4 = ([a = 0, b = 0, c = 0, d = 0]: number[]): boolean =>
  a === 0 ||
  a === 127 ||
  (a === 169 && b === 254) ||
  a >= 224 ||
  (a === 100 && b === 100 && c === 100 && d === 200);

function expandV6(s: string): number[] | null {
  let str = s.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(str);
  if (tail) {
    const q = v4(tail[1]!);
    if (!q) return null;
    const hi = ((q[0]! << 8) | q[1]!).toString(16);
    const lo = ((q[2]! << 8) | q[3]!).toString(16);
    str = `${str.slice(0, -tail[1]!.length)}${hi}:${lo}`;
  }
  const halves = str.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const rest = halves[1] ? halves[1].split(':') : [];
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  if (fill < 0) return null;
  const groups = [...head, ...Array<string>(fill).fill('0'), ...rest];
  if (groups.length !== 8) return null;
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

/** True for an address the owner's servers may not be at (or for anything that is no IP at all). */
export function isOwnerBlockedIp(ip: string): boolean {
  const p4 = v4(ip);
  if (p4) return blockedV4(p4);
  const g = expandV6(ip);
  if (!g) return true;
  const w0 = g[0]!;
  // :: and ::1
  if (g.slice(0, 7).every((x) => x === 0) && (g[7] === 0 || g[7] === 1)) return true;
  if (w0 === 0xfd00 && g[1] === 0x0ec2 && g.slice(2, 7).every((x) => x === 0) && g[7] === 0x254) return true;
  if ((w0 & 0xffc0) === 0xfe80 || (w0 & 0xff00) === 0xff00) return true; // link-local, multicast
  // IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible (::a.b.c.d) and NAT64 (64:ff9b::/96): judged as the v4.
  const mapped = g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff;
  const compat = g.slice(0, 6).every((x) => x === 0);
  const nat64 = w0 === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0);
  if (mapped || compat || nat64) {
    return blockedV4([g[6]! >> 8, g[6]! & 255, g[7]! >> 8, g[7]! & 255]);
  }
  if (w0 === 0x2002) return blockedV4([g[1]! >> 8, g[1]! & 255, g[2]! >> 8, g[2]! & 255]); // 6to4
  return false;
}

/** True for a host name (or IP literal) that is refused before any lookup. */
export function isOwnerBlockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!h || BLOCKED_NAMES.test(h)) return true;
  if (h.startsWith('[') || h.includes(':') || v4(h)) return isOwnerBlockedIp(h);
  return false;
}

/** Same scheme, host and port: the only redirect the owner's fetch follows. */
export const sameOrigin = (a: URL, b: URL): boolean => a.origin === b.origin;
