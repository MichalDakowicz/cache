import { isAuthApiError, type SupabaseClient } from '@supabase/supabase-js';

export type ConfirmResult = 'ok' | 'wrong-password' | 'unreachable';

/**
 * Checks the password against the signed-in owner without replacing the client. The password is
 * only passed to Supabase Auth; nothing is stored or logged here.
 */
export async function confirmPassword(
  client: SupabaseClient,
  password: string,
): Promise<ConfirmResult> {
  try {
    const { data } = await client.auth.getSession();
    const email = data.session?.user.email;
    if (!email) return 'unreachable';
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (!error) return 'ok';
    return isAuthApiError(error) && error.status === 400 ? 'wrong-password' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** When the password was last typed on this device, from the session's own sign-in time. */
export async function sessionSignInAt(client: SupabaseClient): Promise<number | null> {
  try {
    const { data } = await client.auth.getSession();
    const at = data.session?.user.last_sign_in_at;
    const ms = at ? Date.parse(at) : NaN;
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}
