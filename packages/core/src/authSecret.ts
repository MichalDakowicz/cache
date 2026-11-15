import {
  isAuthApiError,
  isAuthRetryableFetchError,
  type AuthError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { deriveAuthSecret, deriveAuthSecretAsync } from '@cache/crypto';

/** The hidden identity of the one owner; also the salt input for the sign-in secret. */
export const OWNER_IDENTITY = 'owner@cache.invalid';

export type CredentialFailure = 'wrong-password' | 'rate-limited' | 'unreachable';
export type CredentialResult = 'ok' | CredentialFailure;

/** What the server sees instead of the password. Never log it. Pure JS Argon2id, whatever is injected. */
export function authSecretFor(password: string): string {
  return deriveAuthSecret(password, OWNER_IDENTITY);
}

/** Same secret, derived by the app's injected Argon2id (native on the phone). Never log it. */
export function authSecretForAsync(password: string): Promise<string> {
  return deriveAuthSecretAsync(password, OWNER_IDENTITY);
}

/** True for a fetch that never reached the server (offline, DNS, refused, CORS). */
export function isNetworkFailure(error: unknown): boolean {
  return isAuthRetryableFetchError(error) || error instanceof TypeError;
}

/**
 * Maps a failed credential call: network failure, a 400 (wrong password) or a 429 (rate limit).
 * Anything else is a bug or an unexpected server answer and is thrown, never disguised.
 */
export function credentialFailure(error: AuthError | Error): CredentialFailure {
  if (isNetworkFailure(error)) return 'unreachable';
  if (isAuthApiError(error)) {
    if (error.status === 400) return 'wrong-password';
    if (error.status === 429) return 'rate-limited';
  }
  throw error;
}

/** Signs in with the derived secret; the raw password never leaves the device. */
export async function signInWithSecret(
  client: SupabaseClient,
  email: string,
  password: string,
): Promise<CredentialResult> {
  let error: AuthError | null;
  try {
    ({ error } = await client.auth.signInWithPassword({
      email,
      password: await authSecretForAsync(password),
    }));
  } catch (thrown) {
    return credentialFailure(thrown as Error);
  }
  return error ? credentialFailure(error) : 'ok';
}
