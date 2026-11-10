import { createClient, isAuthApiError, type SupabaseClient } from '@supabase/supabase-js';
import { fetchServerConfig } from './config';

const OWNER_IDENTITY = 'owner@cache.invalid';
const STORAGE_KEY = 'cache-session';

export interface AuthOptions {
  fetch?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

export type SignInResult =
  { ok: true; client: SupabaseClient } | { ok: false; reason: 'wrong-password' | 'unreachable' };

let current: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (!current) throw new Error('not signed in');
  return current;
}

async function createCacheClient(server: string, options: AuthOptions): Promise<SupabaseClient> {
  const config = await fetchServerConfig(server, options.fetch);
  return createClient(config.apiUrl, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: STORAGE_KEY,
      ...(options.storage ? { storage: options.storage } : {}),
    },
    ...(options.fetch ? { global: { fetch: options.fetch } } : {}),
  });
}

export async function signIn(
  server: string,
  password: string,
  options: AuthOptions = {},
): Promise<SignInResult> {
  try {
    const client = await createCacheClient(server, options);
    const { error } = await client.auth.signInWithPassword({ email: OWNER_IDENTITY, password });
    if (!error) {
      current = client;
      return { ok: true, client };
    }
    const wrong = isAuthApiError(error) && error.status === 400;
    return { ok: false, reason: wrong ? 'wrong-password' : 'unreachable' };
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
}

export async function restoreSession(
  server: string,
  options: AuthOptions = {},
): Promise<SupabaseClient | null> {
  try {
    const client = await createCacheClient(server, options);
    const { data } = await client.auth.getSession();
    if (data.session) current = client;
    return data.session ? client : null;
  } catch {
    return null;
  }
}

/**
 * Calls onSignedOut when the client loses its session: another tab signed out, or the refresh
 * token expired or was revoked. Returns the unsubscribe function.
 */
export function onSignedOut(client: SupabaseClient, onSignedOut: () => void): () => void {
  const { data } = client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') onSignedOut();
  });
  return () => data.subscription.unsubscribe();
}
