import { importAesKey, open, randomBytes, seal } from './aes';
import { fromBase64, toBase64 } from './base64';
import { DEFAULT_KDF_PARAMS, deriveKeyFromPassword, generateSalt, type KdfParams } from './kdf';

export interface WrappedKey {
  v: 1;
  salt: string;
  params: KdfParams;
  nonce: string;
  ciphertext: string;
}

const AAD = new TextEncoder().encode('cache:wrapped-data-key:v1');

/** The one random key that encrypts every secret. Extractable only so it can be re-wrapped. */
export async function generateDataKey(): Promise<CryptoKey> {
  return importAesKey(randomBytes(32), true);
}

export async function wrapDataKey(
  dataKey: CryptoKey,
  password: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<WrappedKey> {
  const salt = generateSalt();
  const kek = await deriveKeyFromPassword(password, salt, params);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
  const sealed = await seal(kek, raw, AAD);
  raw.fill(0);
  return { v: 1, salt: toBase64(salt), params, ...sealed };
}

/** Throws if the password is wrong or the wrapped key was tampered with. */
export async function unwrapDataKey(wrapped: WrappedKey, password: string): Promise<CryptoKey> {
  const kek = await deriveKeyFromPassword(password, fromBase64(wrapped.salt), wrapped.params);
  const raw = await open(kek, wrapped, AAD);
  try {
    return await importAesKey(raw, true);
  } finally {
    raw.fill(0);
  }
}

/** Changes the password by re-wrapping the data key under a fresh salt. Nothing else is re-encrypted. */
export async function rewrapDataKey(
  oldPassword: string,
  newPassword: string,
  wrapped: WrappedKey,
  params: KdfParams = wrapped.params,
): Promise<WrappedKey> {
  const dataKey = await unwrapDataKey(wrapped, oldPassword);
  return wrapDataKey(dataKey, newPassword, params);
}
