import { isAuthApiError, type SupabaseClient } from '@supabase/supabase-js';
import { deriveAuthSecret } from '@cache/crypto';

/** The hidden identity of the one owner; also the salt input for the sign-in secret. */
export const OWNER_IDENTITY = 'owner@cache.invalid';

export type CredentialResult = 'ok' | 'wrong-password' | 'unreachable';

/** What the server sees instead of the password. Never log it. */
export function authSecretFor(password: string): string {
  return deriveAuthSecret(password, OWNER_IDENTITY);
}

function isInvalidCredentials(error: unknown): boolean {
  return isAuthApiError(error as never) && (error as { status?: number }).status === 400;
}

/**
 * Signs in with the derived secret only. MIGRATION: an owner created before the derived secret
 * still has the raw password in GoTrue. If the derived secret is rejected, the raw password is
 * tried once and, when it works, GoTrue is switched to the derived secret straight away. A failed
 * switch never fails the sign-in; the next sign-in retries it. Remove the fallback once the owner
 * has signed in on every device.
 */
export async function signInWithSecret(
  client: SupabaseClient,
  email: string,
  password: string,
): Promise<CredentialResult> {
  const derived = authSecretFor(password);
  const first = await client.auth.signInWithPassword({ email, password: derived });
  if (!first.error) return 'ok';
  if (!isInvalidCredentials(first.error)) return 'unreachable';

  const legacy = await client.auth.signInWithPassword({ email, password });
  if (legacy.error) return isInvalidCredentials(legacy.error) ? 'wrong-password' : 'unreachable';
  try {
    // updateUser reports failure in `error` instead of throwing; either way nothing is assumed
    // done, the sign-in stands and the next one retries.
    await client.auth.updateUser({ password: derived });
  } catch {
    /* signed in anyway; the upgrade is retried next time */
  }
  return 'ok';
}
