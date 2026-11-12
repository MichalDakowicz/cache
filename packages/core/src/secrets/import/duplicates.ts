import { hostOf, stripWww } from './host';
import type { CheckedLogin, ImportedLogin } from './types';

type Known = Pick<ImportedLogin, 'title' | 'username' | 'password' | 'url'>;

const keyOf = (l: Known) =>
  JSON.stringify([stripWww(l.title), l.username, l.password, hostOf(l.url)]);

/** Exact matches (title, username, password, URL host) with what is there already or earlier in the file. */
export function markDuplicates(imported: ImportedLogin[], existing: Known[]): CheckedLogin[] {
  const seen = new Set(existing.map(keyOf));
  return imported.map((login) => {
    const key = keyOf(login);
    const duplicate = seen.has(key);
    seen.add(key);
    return { login, duplicate };
  });
}
