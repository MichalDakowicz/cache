import { SecretsError } from '../errors';
import { buildLogin } from './build';
import type { ImportedLogin } from './types';

interface BwItem {
  type?: unknown;
  name?: unknown;
  notes?: unknown;
  login?: { username?: unknown; password?: unknown; totp?: unknown; uris?: { uri?: unknown }[] };
}

/** Unencrypted Bitwarden JSON export: logins only (type 1); folders and other item types are ignored. */
export function parseBitwarden(text: string): ImportedLogin[] {
  let data: unknown;
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    throw new SecretsError('unreadable-import');
  }
  const file = data as { encrypted?: unknown; items?: unknown } | null;
  if (!file || typeof file !== 'object' || file.encrypted === true || !Array.isArray(file.items)) {
    throw new SecretsError('unreadable-import');
  }
  const logins: ImportedLogin[] = [];
  for (const raw of file.items as (BwItem | null)[]) {
    if (!raw || raw.type !== 1) continue;
    const login = raw.login ?? {};
    const built = buildLogin({
      title: raw.name,
      username: login.username,
      password: login.password,
      url: Array.isArray(login.uris) ? login.uris[0]?.uri : '',
      notes: raw.notes,
      totp: login.totp,
    });
    if (built) logins.push(built);
  }
  return logins;
}
