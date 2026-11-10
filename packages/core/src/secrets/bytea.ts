import { fromBase64, toBase64 } from '@cache/crypto';
import { SecretsError } from './errors';

/** PostgREST speaks bytea as a `\x`-prefixed hex string; @cache/crypto speaks base64. */
export function b64ToBytea(b64: string): string {
  let hex = '\\x';
  for (const b of fromBase64(b64)) hex += b.toString(16).padStart(2, '0');
  return hex;
}

export function byteaToB64(value: unknown): string {
  if (typeof value !== 'string' || !/^\\x([0-9a-f]{2})*$/i.test(value)) {
    throw new SecretsError('corrupt');
  }
  const bytes = new Uint8Array((value.length - 2) / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(value.slice(2 + i * 2, 4 + i * 2), 16);
  }
  return toBase64(bytes);
}
