import { decryptSecret, encryptSecret } from '@cache/crypto';
import { b64ToBytea, byteaToB64 } from './bytea';
import { SecretsError } from './errors';

/** Handle to the unlocked data key. The key itself lives only in this module's memory. */
export interface SecretSession {
  readonly locked: boolean;
  lock(): void;
}

export interface SealedColumns {
  ciphertext: string;
  nonce: string;
}

const keys = new WeakMap<SecretSession, CryptoKey>();

/** Re-imports the key non-extractable so nothing holding the session can export it. */
export async function createSession(dataKey: CryptoKey): Promise<SecretSession> {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
  let sealed: CryptoKey;
  try {
    sealed = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  } finally {
    raw.fill(0);
  }
  const session: SecretSession = {
    get locked() {
      return !keys.has(session);
    },
    lock() {
      keys.delete(session);
    },
  };
  keys.set(session, sealed);
  return session;
}

function keyOf(session: SecretSession): CryptoKey {
  const key = keys.get(session);
  if (!key) throw new SecretsError('locked');
  return key;
}

export async function sealJson(session: SecretSession, value: unknown): Promise<SealedColumns> {
  const sealed = await encryptSecret(keyOf(session), JSON.stringify(value));
  return { ciphertext: b64ToBytea(sealed.ciphertext), nonce: b64ToBytea(sealed.nonce) };
}

export async function openJson<T>(session: SecretSession, row: SealedColumns): Promise<T> {
  const key = keyOf(session);
  try {
    const text = await decryptSecret(key, {
      ciphertext: byteaToB64(row.ciphertext),
      nonce: byteaToB64(row.nonce),
    });
    return JSON.parse(text) as T;
  } catch {
    throw new SecretsError('corrupt');
  }
}
