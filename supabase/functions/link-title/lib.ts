// Pure helpers, no Deno APIs, so vitest can import them too.

export const MAX_URL = 2048;
export const MAX_TITLE = 300;

export function parseHttpUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > MAX_URL) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;
  if (u.href.length > MAX_URL) return null;
  return u;
}

function v4(s: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

function blockedV4(p: number[]): boolean {
  const [a = 0, b = 0, c = 0] = p;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function expandV6(s: string): number[] | null {
  let str = (s.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '');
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

/** True when the address is not a public unicast address (or is not a valid IP at all). */
export function isBlockedIp(ip: string): boolean {
  const p4 = v4(ip);
  if (p4) return blockedV4(p4);
  const g = expandV6(ip);
  if (!g) return true;
  const w0 = g[0]!;
  if (g.slice(0, 7).every((x) => x === 0) && (g[7] === 0 || g[7] === 1)) return true;
  if ((w0 & 0xfe00) === 0xfc00 || (w0 & 0xffc0) === 0xfe80 || (w0 & 0xff00) === 0xff00) return true;
  if ((w0 & 0xffc0) === 0xfec0) return true; // site-local, deprecated
  if (w0 === 0x2001 && (g[1] === 0 || g[1] === 0x0db8)) return true; // Teredo, documentation
  if (w0 === 0x2002) return blockedV4([g[1]! >> 8, g[1]! & 255, g[2]! >> 8, g[2]! & 255]); // 6to4
  const mapped = g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff;
  const compat = g.slice(0, 6).every((x) => x === 0);
  const nat64 = w0 === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0);
  if (mapped || compat || nat64) {
    return blockedV4([g[6]! >> 8, g[6]! & 255, g[7]! >> 8, g[7]! & 255]);
  }
  return false;
}

const BLOCKED_NAMES =
  /^(localhost|host\.docker\.internal|gateway\.docker\.internal|kubernetes\.docker\.internal|host\.containers\.internal)$|\.(localhost|local|internal|lan|home|docker)$/;

export function isBlockedHostname(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!h || BLOCKED_NAMES.test(h)) return true;
  if (h.startsWith('[') || h.includes(':') || v4(h)) return isBlockedIp(h);
  return !h.includes('.');
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

export function decodeEntities(s: string): string {
  return s.replace(
    /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi,
    (all: string, dec?: string, hex?: string, name?: string) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all;
      const cp = dec ? parseInt(dec, 10) : parseInt(hex ?? '', 16);
      const ok = cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff);
      return ok ? String.fromCodePoint(cp) : all;
    },
  );
}

/** A stored null title only counts as known for this long; a real title never expires. */
export const NULL_TITLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function isKnownRow(
  row: { title?: string | null; fetched_at?: string | null } | null | undefined,
  now = Date.now(),
): boolean {
  if (!row) return false;
  if (row.title) return true;
  const at = row.fetched_at ? Date.parse(row.fetched_at) : NaN;
  return Number.isFinite(at) && now - at < NULL_TITLE_TTL_MS;
}

export function isHtmlType(contentType: string): boolean {
  return /^\s*(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType);
}

function validLabel(label: string | undefined): string | null {
  if (!label) return null;
  try {
    return new TextDecoder(label.trim()).encoding;
  } catch {
    return null;
  }
}

/** Charset from the Content-Type header, else a meta tag in the first 1 KB, else utf-8. */
export function sniffCharset(contentType: string, head: Uint8Array): string {
  const fromHeader = validLabel(/charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType)?.[1]);
  if (fromHeader) return fromHeader;
  const ascii = new TextDecoder('latin1').decode(head.subarray(0, 1024));
  for (const tag of ascii.match(/<meta\b[^>]*>/gi) ?? []) {
    const label = validLabel(/charset\s*=\s*["']?([\w.:-]+)/i.exec(tag)?.[1]);
    if (label) return label;
  }
  return 'utf-8';
}

export function decodeHtml(bytes: Uint8Array, contentType: string): string {
  return new TextDecoder(sniffCharset(contentType, bytes), { fatal: false }).decode(bytes);
}

function clean(raw: string): string | null {
  const t = decodeEntities(raw).replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE).trim();
  return t || null;
}

export function extractTitle(html: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/\b(?:property|name)\s*=\s*["']?og:title["']?/i.test(tag)) continue;
    const c = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const t = c ? clean(c[1] ?? c[2] ?? c[3] ?? '') : null;
    if (t) return t;
  }
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? clean(m[1]!) : null;
}
