import { argon2id } from '@noble/hashes/argon2';
import { importAesKey, randomBytes } from './aes';

export interface KdfParams {
  /** memory in KiB */
  m: number;
  /** iterations */
  t: number;
  /** parallelism */
  p: number;
}

export const DEFAULT_KDF_PARAMS: KdfParams = { m: 65536, t: 3, p: 1 };

export function generateSalt(): Uint8Array {
  return randomBytes(16);
}

/** Derives the key-wrapping key. It only ever wraps the data key; it never touches secrets. */
export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<CryptoKey> {
  const raw = argon2id(new TextEncoder().encode(password), salt, { ...params, dkLen: 32 });
  try {
    return await importAesKey(raw, false);
  } finally {
    raw.fill(0);
  }
}
