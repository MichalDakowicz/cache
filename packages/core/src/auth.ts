import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { OWNER_IDENTITY, signInWithSecret, type CredentialFailure } from './authSecret';
import { classifyRestoreError } from './authRefusal';
import { fetchServerConfig } from './config';

const STORAGE_KEY = 'cache-session';

export interface AuthOptions {
  fetch?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

export type SignInResult =
  { ok: true; client: SupabaseClient } | { ok: false; reason: CredentialFailure };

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

/**
 * Signs in. With `reuse` (the signed-out gate, same server) the existing client takes the new
 * session, so nothing holding that client is orphaned. A server that does not answer as a Cache
 * is 'unreachable'; any other unexpected failure is thrown.
 */
export async function signIn(
  server: string,
  password: string,
  options: AuthOptions & { reuse?: SupabaseClient } = {},
): Promise<SignInResult> {
  let client: SupabaseClient;
  try {
    client = options.reuse ?? (await createCacheClient(server, options));
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
  const result = await signInWithSecret(client, OWNER_IDENTITY, password);
  if (result !== 'ok') return { ok: false, reason: result };
  current = client;
  return { ok: true, client };
}

/** Why there is no session: none was kept, the server refused it, or the server could not be asked. */
export type RestoreResult =
  { client: SupabaseClient } | { client: null; reason: 'none' | 'refused' | 'unreachable' };

function hasKeptSession(options: AuthOptions): boolean {
  try {
    const storage = options.storage ?? globalThis.localStorage;
    return storage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export async function restoreSession(
  server: string,
  options: AuthOptions = {},
): Promise<RestoreResult> {
  const kept = hasKeptSession(options);
  try {
    const client = await createCacheClient(server, options);
    const { data, error } = await client.auth.getSession();
    if (data.session) {
      current = client;
      return { client };
    }
    // the client's own start-up already tried the refresh: a refusal removes the kept session
    // without an error left to report, a failure to ask leaves it in place and fails again here
    if (error) return { client: null, reason: classifyRestoreError(error) };
    return { client: null, reason: kept ? 'refused' : 'none' };
  } catch {
    return { client: null, reason: 'unreachable' };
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
