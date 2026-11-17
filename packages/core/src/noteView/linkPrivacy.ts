import { firstLink } from './webLinks';

const CODE = /(```|~~~)[\s\S]*?(\1|$)|`[^`\n]*`/g;

/** The first web link that is not inside a code fence or inline code. */
export function proseLink(text: string): { url: string } | null {
  return firstLink(text.replace(CODE, (m) => ' '.repeat(m.length)));
}

const SECRET_PARAMS = new Set([
  'token',
  'access_token',
  'id_token',
  'code',
  'key',
  'apikey',
  'api_key',
  'sig',
  'signature',
  'auth',
  'reset',
  'invite',
  'magic',
  'otp',
  'session',
  'sid',
  'password',
  'pass',
  'secret',
]);
const SECRET_PATH = /\/(?:reset|verify|invite|magic|oauth|confirm)|\/login\//i;

/** Single-use or private links (reset, invite, magic, tokens): never sent to a server to be fetched. */
export function isSensitiveUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (SECRET_PATH.test(u.pathname)) return true;
    const names = [
      ...new URLSearchParams(u.search).keys(),
      ...new URLSearchParams(u.hash.replace(/^#\??/, '')).keys(),
    ];
    return names.some((n) => SECRET_PARAMS.has(n.toLowerCase()));
  } catch {
    return true;
  }
}

export interface RowLink {
  url: string;
  /** Whether the page's title may be asked for; otherwise the row shows the host. */
  ask: boolean;
}

/**
 * The link a note's row shows: the first one outside code, else the first one in code. Only a
 * link outside code that is not sensitive is ever asked about.
 */
export function rowLink(text: string, code = ''): RowLink | null {
  const prose = proseLink(text);
  if (prose) return { url: prose.url, ask: !isSensitiveUrl(prose.url) };
  const any = firstLink(text) ?? firstLink(code);
  return any ? { url: any.url, ask: false } : null;
}
