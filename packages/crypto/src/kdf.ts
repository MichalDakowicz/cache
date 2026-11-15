import { argon2id } from '@noble/hashes/argon2';
import { importAesKey, randomBytes } from './aes';
import { runArgon2id } from './argon';
import { toBase64 } from './base64';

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

const passwordBytes = (password: string): Uint8Array =>
  new TextEncoder().encode(password.normalize('NFC'));

/** Derives the key-wrapping key. It only ever wraps the data key; it never touches secrets. */
export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<CryptoKey> {
  const raw = await runArgon2id(passwordBytes(password), salt, { ...params, dkLen: 32 });
  try {
    return await importAesKey(raw, false);
  } finally {
    raw.fill(0);
  }
}

/**
 * OWASP's Argon2id minimum, cheaper than the vault wrap, because it runs on every sign-in and
 * unlock (about 1 s in a browser). The server stores a bcrypt hash of the result, which is a second cost on top of this.
 */
export const AUTH_KDF_PARAMS: KdfParams = { m: 19456, t: 2, p: 1 };

const AUTH_SALT_DOMAIN = 'cache-auth-v1:';

const authSalt = (identity: string): Uint8Array =>
  new TextEncoder().encode(AUTH_SALT_DOMAIN + identity);

function authSecretOf(raw: Uint8Array): string {
  try {
    return toBase64(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } finally {
    raw.fill(0);
  }
}

/**
 * The only thing the server ever receives as the sign-in password. It is Argon2id of the real
 * password under a deterministic salt (domain label + the instance's hidden identity), so the
 * same password always gives the same secret but it can never unwrap the vault: the vault wrap
 * uses a random per-wrap salt and its own key. Output is 32 bytes as 43 base64url characters,
 * well under GoTrue's 72-byte limit.
 *
 * Synchronous and always pure JS. Code that must honour `setArgon2id` calls the async one.
 */
export function deriveAuthSecret(
  password: string,
  identity: string,
  params: KdfParams = AUTH_KDF_PARAMS,
): string {
  return authSecretOf(
    argon2id(passwordBytes(password), authSalt(identity), { ...params, dkLen: 32 }),
  );
}

/** The same secret as `deriveAuthSecret`, computed by whichever Argon2id the app injected. */
export async function deriveAuthSecretAsync(
  password: string,
  identity: string,
  params: KdfParams = AUTH_KDF_PARAMS,
): Promise<string> {
  const raw = await runArgon2id(passwordBytes(password), authSalt(identity), {
    ...params,
    dkLen: 32,
  });
  return authSecretOf(raw);
}
