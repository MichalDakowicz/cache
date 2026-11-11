import type { SupabaseClient } from '@supabase/supabase-js';
import { isNetworkFailure, signInWithSecret, type CredentialResult } from '../authSecret';

export type ConfirmResult = CredentialResult;
/** `no-session`: nobody to check against, a refused or missing session rather than a network problem. */
export type ServerCheck = ConfirmResult | 'no-session';

/** Re-auth opens a second session; end the one it replaced so refresh tokens do not pile up. */
async function revokeQuietly(client: SupabaseClient, token: string): Promise<void> {
  try {
    await client.auth.admin.signOut(token, 'local');
  } catch {
    /* the old session simply expires on its own */
  }
}

/**
 * Checks the password against the signed-in owner without replacing the client. Only a secret
 * derived from the password goes to Supabase Auth; nothing is stored or logged here.
 */
export async function checkPasswordOnServer(
  client: SupabaseClient,
  password: string,
): Promise<ServerCheck> {
  try {
    const { data } = await client.auth.getSession();
    const email = data.session?.user.email;
    if (!email) return 'no-session';
    const oldToken = data.session?.access_token;
    const result = await signInWithSecret(client, email, password);
    if (result === 'ok' && oldToken) await revokeQuietly(client, oldToken);
    return result;
  } catch (err) {
    // only a network failure is 'unreachable'; anything else is a bug and surfaces as one
    if (isNetworkFailure(err)) return 'unreachable';
    throw err;
  }
}

export async function confirmPassword(
  client: SupabaseClient,
  password: string,
): Promise<ConfirmResult> {
  const result = await checkPasswordOnServer(client, password);
  return result === 'no-session' ? 'unreachable' : result;
}
