import { SecretsError } from '../errors';
import { parseBitwarden } from './bitwarden';
import { parseCsvLogins } from './csvLogins';
import type { ParsedImport } from './types';

/** Picks the format from the content; the name only has to be a plausible .json or .csv. */
export function detectAndParse(fileName: string, text: string): ParsedImport {
  const body = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).trimStart();
  if (/\.json$/i.test(fileName) || body.startsWith('{')) {
    return { format: 'bitwarden', logins: parseBitwarden(body) };
  }
  if (/\.csv$/i.test(fileName)) return parseCsvLogins(body);
  throw new SecretsError('unreadable-import');
}
