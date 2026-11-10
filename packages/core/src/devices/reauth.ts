import { isAuthApiError, type SupabaseClient } from '@supabase/supabase-js';

export type ConfirmResult = 'ok' | 'wrong-password' | 'unreachable';

/** Re-auth opens a second session; end the one it replaced so refresh tokens do not pile up. */
async function revokeQuietly(client: SupabaseClient, token: string): Promise<void> {
  try {
    await client.auth.admin.signOut(token, 'local');
  } catch {
    /* the old session simply expires on its own */
  }
}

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
    const oldToken = data.session?.access_token;
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (!error) {
      if (oldToken) await revokeQuietly(client, oldToken);
      return 'ok';
    }
    return isAuthApiError(error) && error.status === 400 ? 'wrong-password' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}
