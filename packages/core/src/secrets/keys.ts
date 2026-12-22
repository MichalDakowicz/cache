import {
  isAuthApiError,
  isAuthSessionMissingError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import {
  DEFAULT_KDF_PARAMS,
  generateDataKey,
  rewrapDataKey,
  unwrapDataKey,
  wrapDataKey,
  type KdfParams,
  type WrappedKey,
} from '@cache/crypto';
import { getClient } from '../auth';
import { authSecretForAsync } from '../authSecret';
import { b64ToBytea, byteaToB64 } from './bytea';
import { mirrorKeyWrap, readKeyWrap, type StoredKeyWrap } from './copy';
import { check, SecretsError } from './errors';
import { createSession, type DataKeyTap, type SecretSession } from './session';

export interface KeyOptions {
  kdf?: KdfParams;
  /** For a device that keeps the raw key in its own secure storage (the phone's Keystore). */
  onDataKey?: DataKeyTap;
}

type KeyWrapRow = StoredKeyWrap;

const UNIQUE_VIOLATION = '23505';
const COLUMNS = 'wrapped_key, nonce, kdf_salt, kdf_params';

function toColumns(w: WrappedKey) {
  return {
    wrapped_key: b64ToBytea(w.ciphertext),
    nonce: b64ToBytea(w.nonce),
    kdf: 'argon2id',
    kdf_salt: b64ToBytea(w.salt),
    kdf_params: w.params,
  };
}

function fromRow(r: KeyWrapRow): WrappedKey {
  return {
    v: 1,
    salt: byteaToB64(r.kdf_salt),
    params: r.kdf_params,
    nonce: byteaToB64(r.nonce),
    ciphertext: byteaToB64(r.wrapped_key),
  };
}

/**
 * The wrapped key as the server has it, remembered on this device as it was read. With no way to
 * reach the server the remembered one answers, so the password can still be checked offline.
 */
async function fetchWrap(client: SupabaseClient): Promise<WrappedKey | null> {
  const result = await client.from('key_wrap').select(COLUMNS).maybeSingle();
  if (result.error && result.status === 0) {
    const kept = await readKeyWrap();
    if (!kept) throw new SecretsError('request-failed');
    return fromRow(kept);
  }
  const row = check(result) as unknown as KeyWrapRow | null;
  if (!row) return null;
  await mirrorKeyWrap(row);
  return fromRow(row);
}

/** Reads the wrapped key from the server so the copy on this device is current; never throws. */
export async function refreshKeyWrap(): Promise<void> {
  try {
    await fetchWrap(getClient());
  } catch {
    // offline or not set up: the copy stays as it is
  }
}

export async function isSecretsSetUp(): Promise<boolean> {
  return (await fetchWrap(getClient())) !== null;
}

/** First use: creates the random data key and stores it wrapped by the password. */
export async function setupSecrets(
  password: string,
  options: KeyOptions = {},
): Promise<SecretSession> {
  const client = getClient();
  if (await fetchWrap(client)) throw new SecretsError('already-setup');
  const dataKey = await generateDataKey();
  const wrapped = await wrapDataKey(dataKey, password, options.kdf ?? DEFAULT_KDF_PARAMS);
  const inserted = await client.from('key_wrap').insert({ id: true, ...toColumns(wrapped) });
  // A second tab finishing first setup hits the primary key: it lost the race, nothing is wrong.
  if (inserted.error?.code === UNIQUE_VIOLATION) throw new SecretsError('already-setup');
  check(inserted);
  await mirrorKeyWrap(toColumns(wrapped));
  return createSession(dataKey, options.onDataKey);
}

export async function unlockSecrets(
  password: string,
  options: Pick<KeyOptions, 'onDataKey'> = {},
): Promise<SecretSession> {
  const wrapped = await fetchWrap(getClient());
  if (!wrapped) throw new SecretsError('not-setup');
  let dataKey: CryptoKey;
  try {
    dataKey = await unwrapDataKey(wrapped, password);
  } catch {
    throw new SecretsError('wrong-password');
  }
  return createSession(dataKey, options.onDataKey);
}

/**
 * Re-wraps the one data key under the new password and moves GoTrue to the new derived sign-in
 * secret; no secret row is touched. Order: verify the old password by re-wrapping in memory,
 * switch GoTrue, then store the new wrap. If storing the wrap fails, GoTrue is put back on the
 * old secret, so the old password keeps working for both. An updateUser that fails without a
 * clear refusal (timeout, network) is rolled back the same way, since it may have gone through. Only if that rollback also fails do
 * the two disagree; then it throws 'inconsistent' and the owner recovers with scripts/setup-owner.mjs
 * (reset to the old password) since the stored wrap is still the old one.
 */
export async function changePassword(
  oldPassword: string,
  newPassword: string,
  options: KeyOptions = {},
): Promise<void> {
  const client = getClient();
  const wrapped = await fetchWrap(client);
  if (!wrapped) throw new SecretsError('not-setup');
  let next: WrappedKey;
  try {
    next = await rewrapDataKey(oldPassword, newPassword, wrapped, options.kdf ?? wrapped.params);
  } catch {
    throw new SecretsError('wrong-password');
  }
  const target = await authSecretForAsync(newPassword);
  const failure = await updateAuthSecret(client, target);
  if (failure) {
    // Only a clear refusal proves GoTrue still holds the old secret. After a timeout or a dropped
    // connection it may or may not have switched, so it is put back on the old secret to be sure.
    if (isDefinitive(failure.error)) throw new SecretsError('request-failed');
    if (!(await restoreOldSecret(client, oldPassword))) throw new SecretsError('inconsistent');
    throw new SecretsError('request-failed');
  }
  try {
    check(
      await client.from('key_wrap').update(toColumns(next)).eq('id', true).select('id').single(),
    );
  } catch (err) {
    if (!(await restoreOldSecret(client, oldPassword))) throw new SecretsError('inconsistent');
    throw err;
  }
  await mirrorKeyWrap(toColumns(next));
}

type Failure = { error: unknown };

/** updateUser reports most failures in `error` and throws on others; both count as a failure. */
async function updateAuthSecret(client: SupabaseClient, secret: string): Promise<Failure | null> {
  try {
    const { error } = await client.auth.updateUser({ password: secret });
    return error ? { error } : null;
  } catch (error) {
    return { error };
  }
}

/** The server answered and said no (4xx, not a timeout), or the call was never made. */
function isDefinitive(error: unknown): boolean {
  if (isAuthSessionMissingError(error)) return true;
  if (!isAuthApiError(error)) return false;
  const status = (error as { status?: number }).status ?? 0;
  return status >= 400 && status < 500 && status !== 408;
}

async function restoreOldSecret(client: SupabaseClient, oldPassword: string): Promise<boolean> {
  return (await updateAuthSecret(client, await authSecretForAsync(oldPassword))) === null;
}
