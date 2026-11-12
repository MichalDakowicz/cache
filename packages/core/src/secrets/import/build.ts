import { isValidTotp } from '../totp';
import { siteHost } from './host';
import type { ImportedLogin } from './types';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** One login from loose fields; null when the row holds nothing worth keeping. */
export function buildLogin(f: {
  title?: unknown;
  username?: unknown;
  password?: unknown;
  url?: unknown;
  notes?: unknown;
  totp?: unknown;
}): ImportedLogin | null {
  const username = text(f.username);
  const password = text(f.password);
  const url = text(f.url).trim();
  const notes = text(f.notes);
  // a key that cannot make a code is not worth keeping; the login still comes in
  const key = text(f.totp).trim();
  const totp = isValidTotp(key) ? key : '';
  const title = text(f.title).trim() || siteHost(url) || username;
  if (!title && !password && !url && !notes && !totp) return null;
  return { title, username, password, url, notes, totp };
}
