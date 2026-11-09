export interface TotpOptions {
  digits?: number;
  period?: number;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(text: string): Uint8Array {
  const clean = text.toUpperCase().replace(/[\s=-]/g, '');
  const out: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('invalid totp secret');
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function resolve(secret: string, options: TotpOptions) {
  if (!secret.startsWith('otpauth://')) {
    return { key: secret, digits: options.digits ?? 6, period: options.period ?? 30 };
  }
  const p = new URL(secret).searchParams;
  return {
    key: p.get('secret') ?? '',
    digits: options.digits ?? Number(p.get('digits') ?? 6),
    period: options.period ?? Number(p.get('period') ?? 30),
  };
}

/** RFC 6238 (HMAC-SHA1). `now` is milliseconds since the epoch. */
export async function totpCode(
  secret: string,
  now: number = Date.now(),
  options: TotpOptions = {},
): Promise<string> {
  const { key, digits, period } = resolve(secret, options);
  const counter = BigInt(Math.floor(now / 1000 / period));
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, counter);
  const raw = base32Decode(key);
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    raw as Uint8Array<ArrayBuffer>,
    { name: 'HMAC', hash: 'SHA-1' },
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
