import { fromBase64, toBase64 } from './base64';

const NONCE_BYTES = 12;

export interface Sealed {
  ciphertext: string;
  nonce: string;
}

// Web Crypto's BufferSource typing rejects Uint8Array<ArrayBufferLike>; the data is always a plain buffer.
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;

export function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

export async function importAesKey(raw: Uint8Array, extractable: boolean): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', buf(raw), 'AES-GCM', extractable, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, plain: Uint8Array, aad: Uint8Array): Promise<Sealed> {
  const nonce = randomBytes(NONCE_BYTES);
  const out = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: buf(nonce), additionalData: buf(aad) },
    key,
    buf(plain),
  );
  return { ciphertext: toBase64(new Uint8Array(out)), nonce: toBase64(nonce) };
}

export async function open(key: CryptoKey, sealed: Sealed, aad: Uint8Array): Promise<Uint8Array> {
  const out = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buf(fromBase64(sealed.nonce)), additionalData: buf(aad) },
    key,
    buf(fromBase64(sealed.ciphertext)),
  );
  return new Uint8Array(out);
}
