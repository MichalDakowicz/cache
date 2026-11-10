import type { DotenvEntry } from './dotenv';

const CREDENTIAL_URL = /^[a-z][a-z0-9+.-]*:\/\/[^\s/@:]*:[^\s/@]+@/i;

/** Splits on `_ - .` and on camelCase humps, so `apiKey` and `API_KEY` read the same. */
function parts(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

// Err towards hiding: a masked plain value costs a click, an exposed secret costs more.
function secretPart(p: string): boolean {
  return (
    p.startsWith('PASS') ||
    p.startsWith('AUTH') ||
    p.startsWith('PRIVATE') ||
    p.startsWith('SECRET') ||
    p.startsWith('TOKEN') ||
    p.startsWith('PWD') ||
    p.startsWith('CREDENTIAL') ||
    p === 'DSN' ||
    p === 'KEY' ||
    p === 'KEYS' ||
    /.(KEY|SECRET|TOKEN|DSN)$/.test(p)
  );
}

/** `SK_LIVE_…` and `SK_TEST_…`: the word SK followed by LIVE or TEST. */
function stripeStyle(words: string[]): boolean {
  return words.some((w, i) => w === 'SK' && (words[i + 1] === 'LIVE' || words[i + 1] === 'TEST'));
}

/** Whether an env value is hidden by default: by its key name or by credentials inside a URL. */
export function isSecretKey(key: string, value: string): boolean {
  const words = parts(key);
  return words.some(secretPart) || stripeStyle(words) || CREDENTIAL_URL.test(value.trim());
}

/** The entry's own `masked` flag wins over the rule. */
export function isMasked(entry: Pick<DotenvEntry, 'key' | 'value' | 'masked'>): boolean {
  return entry.masked ?? isSecretKey(entry.key, entry.value);
}
