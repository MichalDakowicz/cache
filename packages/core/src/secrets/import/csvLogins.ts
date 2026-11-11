import { SecretsError } from '../errors';
import { buildLogin } from './build';
import { detectDelimiter, parseCsv } from './csv';
import type { ImportFormat, ImportedLogin } from './types';

const TITLE = ['title', 'account', 'name'];
const USER = ['login name', 'username', 'login_username'];
const PASSWORD = ['password', 'login_password'];
const SITE = ['web site', 'website', 'url', 'login_uri'];
const NOTES = ['comments', 'notes', 'note'];
const TOTP = ['totp', 'login_totp', 'otpauth'];

/** Which program wrote the header; null when it is none of the known ones. */
function csvFormat(names: string[]): ImportFormat | null {
  const has = (n: string) => names.includes(n);
  if (has('login_password') && has('login_username')) return 'bitwarden';
  if (!has('password')) return null;
  if (has('title') || has('account') || has('login name')) return 'keepass';
  if (!has('url') || !has('username')) return null;
  return has('httprealm') || has('guid') ? 'firefox' : 'chrome';
}

export function parseCsvLogins(text: string): { format: ImportFormat; logins: ImportedLogin[] } {
  const [header, ...rows] = parseCsv(text, detectDelimiter(text));
  const names = (header ?? []).map((c) => c.trim().toLowerCase());
  const format = csvFormat(names);
  if (!format) throw new SecretsError('unreadable-import');
  /** The first of `options` the header has: the list's order decides, not the header's. */
  const col = (row: string[], options: string[]): string => {
    for (const option of options) {
      const at = names.indexOf(option);
      if (at >= 0) return row[at] ?? '';
    }
    return '';
  };
  const typed = format === 'bitwarden' && names.includes('type');
  const logins: ImportedLogin[] = [];
  for (const row of rows) {
    if (typed && col(row, ['type']).trim().toLowerCase() !== 'login') continue;
    const built = buildLogin({
      title: col(row, TITLE),
      username: col(row, USER),
      password: col(row, PASSWORD),
      // Bitwarden keeps several addresses, one per line
      url: col(row, SITE).split(/\r?\n/)[0],
      notes: col(row, NOTES),
      totp: col(row, TOTP),
    });
    if (built) logins.push(built);
  }
  return { format, logins };
}
