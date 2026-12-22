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

/** Gets a copy of the raw data key; whoever takes it keeps it safe and zeroes it. */
export type DataKeyTap = (raw: Uint8Array) => void;

/** Re-imports the key non-extractable so nothing holding the session can export it. */
export async function createSession(
  dataKey: CryptoKey,
  onDataKey?: DataKeyTap,
): Promise<SecretSession> {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
  try {
    onDataKey?.(raw.slice());
    return sessionFromKey(await importDataKey(raw));
  } finally {
    raw.fill(0);
  }
}

/**
 * A session around a key that is already non-extractable, e.g. one a device kept in IndexedDB.
 * Extractable keys are refused so a session can never hand out raw key bytes.
 */
export function sessionFromKey(key: CryptoKey): SecretSession {
  if (key.extractable || key.type !== 'secret' || key.algorithm.name !== 'AES-GCM') {
    throw new SecretsError('corrupt');
  }
  const session: SecretSession = {
    get locked() {
      return !keys.has(session);
    },
    lock() {
      keys.delete(session);
    },
  };
  keys.set(session, key);
  return session;
}

/**
 * The raw 32-byte data key a device kept in secure storage (Android Keystore), imported
 * non-extractable; zeroing the caller's bytes afterwards is the caller's job.
 */
export async function importDataKey(bytes: Uint8Array): Promise<CryptoKey> {
  if (bytes.length !== 32) throw new SecretsError('corrupt');
  const copy = new Uint8Array(bytes);
  try {
    return await crypto.subtle.importKey('raw', copy, 'AES-GCM', false, ['encrypt', 'decrypt']);
  } finally {
    copy.fill(0);
  }
}

export async function sessionFromRawKey(bytes: Uint8Array): Promise<SecretSession> {
  return sessionFromKey(await importDataKey(bytes));
}

/** The sealed key, for a device to keep in IndexedDB (structured clone; no raw bytes exist). */
export function deviceKeyOf(session: SecretSession): CryptoKey {
  return keyOf(session);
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
