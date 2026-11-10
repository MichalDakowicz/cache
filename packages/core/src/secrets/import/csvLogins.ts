import { SecretsError } from '../errors';
import { buildLogin } from './build';
import { parseCsv } from './csv';
import type { ImportFormat, ImportedLogin } from './types';

type CsvFormat = Exclude<ImportFormat, 'bitwarden'>;

const TITLE = ['title', 'account', 'name'];
const USER = ['login name', 'username'];
const SITE = ['web site', 'website', 'url'];
const NOTES = ['comments', 'notes', 'note'];

/** keepass when the header uses KeePass names, chrome for name,url,username,password; null otherwise. */
function csvFormat(names: string[]): CsvFormat | null {
  if (!names.includes('password')) return null;
  if (names.includes('title') || names.includes('account') || names.includes('login name')) {
    return 'keepass';
  }
  return names.includes('url') && names.includes('username') ? 'chrome' : null;
}

export function parseCsvLogins(text: string): { format: CsvFormat; logins: ImportedLogin[] } {
  const [header, ...rows] = parseCsv(text);
  const names = (header ?? []).map((c) => c.trim().toLowerCase());
  const format = csvFormat(names);
  if (!format) throw new SecretsError('unreadable-import');
  const col = (row: string[], options: string[]): string => {
    const at = names.findIndex((n) => options.includes(n));
    return at < 0 ? '' : (row[at] ?? '');
  };
  const logins: ImportedLogin[] = [];
  for (const row of rows) {
    const built = buildLogin({
      title: col(row, TITLE),
      username: col(row, USER),
      password: col(row, ['password']),
      url: col(row, SITE),
      notes: col(row, NOTES),
      totp: col(row, ['totp']),
    });
    if (built) logins.push(built);
  }
  return { format, logins };
}
