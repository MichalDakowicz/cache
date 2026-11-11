import { SecretsError } from './errors';

export type TotpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';

export interface TotpOptions {
  digits?: number;
  period?: number;
  algorithm?: TotpAlgorithm;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const HASH: Record<TotpAlgorithm, string> = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };
const invalid = () => new SecretsError('invalid-totp');

function base32Decode(text: string): Uint8Array {
  const clean = text.toUpperCase().replace(/[\s=-]/g, '');
  if (!clean) throw invalid();
  const out: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw invalid();
    acc = ((acc << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function number(value: string | null | undefined, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n)) throw invalid();
  return n;
}

function algorithmOf(name: string | null | undefined): TotpAlgorithm {
  const upper = (name ?? 'SHA1').toUpperCase().replace('-', '');
  if (upper === 'SHA1' || upper === 'SHA256' || upper === 'SHA512') return upper;
  throw invalid();
}

function resolve(secret: string, options: TotpOptions) {
  let key = secret;
  let params = new URLSearchParams();
  if (secret.trim().toLowerCase().startsWith('otpauth://')) {
    let url: URL;
    try {
      url = new URL(secret.trim());
    } catch {
      throw invalid();
    }
    if (url.hostname.toLowerCase() !== 'totp') throw invalid();
    params = url.searchParams;
    key = params.get('secret') ?? '';
  }
  const digits = options.digits ?? number(params.get('digits'), 6);
  const period = options.period ?? number(params.get('period'), 30);
  if (digits < 1 || digits > 10 || period < 1) throw invalid();
  return {
    key,
    digits,
    period,
    algorithm: options.algorithm ?? algorithmOf(params.get('algorithm')),
  };
}

/** A key that decodes to nothing (one stray character) cannot sign anything. */
function keyBytes(key: string): Uint8Array {
  const raw = base32Decode(key);
  if (!raw.length) throw invalid();
  return raw;
}

/** Whether a setup key or otpauth link can make a code; no code is made. Empty is not valid. */
export function isValidTotp(secret: string, options: TotpOptions = {}): boolean {
  try {
    keyBytes(resolve(secret, options).key);
    return true;
  } catch {
    return false;
  }
}

/** RFC 6238. `now` is milliseconds since the epoch. Throws SecretsError('invalid-totp'). */
export async function totpCode(
  secret: string,
  now: number = Date.now(),
  options: TotpOptions = {},
): Promise<string> {
  const { key, digits, period, algorithm } = resolve(secret, options);
  const raw = keyBytes(key);
  const counter = BigInt(Math.floor(now / 1000 / period));
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, counter);
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    raw as Uint8Array<ArrayBuffer>,
    { name: 'HMAC', hash: HASH[algorithm] },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, msg));
  const off = (mac[mac.length - 1] as number) & 0x0f;
  const bin = new DataView(mac.buffer).getUint32(off) & 0x7fffffff;
  return String(bin % 10 ** digits).padStart(digits, '0');
}

/** Seconds left in the current code window, for the countdown ring. */
export function totpSecondsLeft(now: number = Date.now(), period = 30): number {
  return period - (Math.floor(now / 1000) % period);
}
