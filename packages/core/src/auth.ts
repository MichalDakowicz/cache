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
    if (!error) return { ok: true, client };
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
    return data.session ? client : null;
  } catch {
    return null;
  }
}
