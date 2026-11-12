import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { OWNER_IDENTITY, signInWithSecret, type CredentialFailure } from './authSecret';
import { classifyRestoreError } from './authRefusal';
import { fetchServerConfig, type ServerConfig } from './config';

const STORAGE_KEY = 'cache-session';
const CONFIG_KEY = 'cache-server-config';

export interface AuthOptions {
  fetch?: typeof fetch;
  /** How long a start waits for the server to confirm a kept session before opening without it. */
  settleMs?: number;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

export type SignInResult =
  { ok: true; client: SupabaseClient } | { ok: false; reason: CredentialFailure };

let current: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (!current) throw new Error('not signed in');
  return current;
}

function keptStorage(options: AuthOptions): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return options.storage ?? globalThis.localStorage;
  } catch {
    return null;
  }
}

/** The public address and anon key last served by this server, so a start without network can build the client. */
function cachedConfig(server: string, options: AuthOptions): ServerConfig | null {
  try {
    const raw = JSON.parse(keptStorage(options)?.getItem(CONFIG_KEY) ?? '') as Record<
      string,
      unknown
    >;
    const { apiUrl, anonKey } = raw;
    return raw.server === server && typeof apiUrl === 'string' && typeof anonKey === 'string'
      ? { apiUrl, anonKey }
      : null;
  } catch {
    return null;
  }
}

function rememberConfig(server: string, config: ServerConfig, options: AuthOptions): void {
  try {
    keptStorage(options)?.setItem(CONFIG_KEY, JSON.stringify({ server, ...config }));
  } catch {
    /* without it a start offline just shows the sign-in screen */
  }
}

/** The config is remembered only once a session came of it: a wrong try must not replace it. */
async function createCacheClient(
  server: string,
  options: AuthOptions,
): Promise<{ client: SupabaseClient; config: ServerConfig }> {
  const config = await fetchServerConfig(server, options.fetch);
  return { client: buildClient(config, options), config };
}

function buildClient(config: ServerConfig, options: AuthOptions): SupabaseClient {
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
  let config: ServerConfig | null = null;
  try {
    if (options.reuse) client = options.reuse;
    else ({ client, config } = await createCacheClient(server, options));
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
  const result = await signInWithSecret(client, OWNER_IDENTITY, password);
  if (result !== 'ok') return { ok: false, reason: result };
  if (config) rememberConfig(server, config, options);
  current = client;
  return { ok: true, client };
}

/**
 * Why there is no session: none was kept, the server refused it, or the server could not be asked.
 * A kept session that could not be checked still opens (`offline`): it keeps trying to refresh
 * itself, and a refusal then ends it like any other.
 */
export type RestoreResult =
  | { client: SupabaseClient; offline?: true }
  | { client: null; reason: 'none' | 'refused' | 'unreachable' };

function hasKeptSession(options: AuthOptions): boolean {
  try {
    const storage = options.storage ?? globalThis.localStorage;
    return storage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

const SETTLE_MS = 3000;

/** The client retries a failed refresh for many seconds; a start does not wait for all of them. */
function withinSettle<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('settle timeout')), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error as Error);
      },
    );
  });
}

export async function restoreSession(
  server: string,
  options: AuthOptions = {},
): Promise<RestoreResult> {
  const kept = hasKeptSession(options);
  let client: SupabaseClient;
  let reached = true;
  try {
    const made = await createCacheClient(server, options);
    client = made.client;
    // a restore is for the server this device already belongs to, not a trial of another one
    rememberConfig(server, made.config, options);
  } catch {
    // no answer from the server: a kept session and the config it last served are enough to start
    const cached = kept ? cachedConfig(server, options) : null;
    if (!cached) return { client: null, reason: 'unreachable' };
    client = buildClient(cached, options);
    reached = false;
  }
  const opened = (): RestoreResult => {
    current = client;
    return reached ? { client } : { client, offline: true };
  };
  try {
    const { data, error } = await withinSettle(
      client.auth.getSession(),
      options.settleMs ?? SETTLE_MS,
    );
    if (data.session) return opened();
    // the client's own start-up already tried the refresh: a refusal removes the kept session
    // without an error left to report, a failure to ask leaves it in place and fails again here
    if (!error) return { client: null, reason: kept ? 'refused' : 'none' };
    if (classifyRestoreError(error) === 'refused') return { client: null, reason: 'refused' };
  } catch {
    // treated like any failure to ask
  }
  if (!kept) return { client: null, reason: 'unreachable' };
  reached = false;
  return opened();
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

/**
 * Asks, without any session, whether this device's own row was revoked. A revoke deletes the
 * session, so a device that was away can only learn it this way. null: no answer (offline, an
 * older server, anything unexpected), which must never be treated as a yes.
 */
export async function askDeviceRevoked(
  server: string,
  deviceId: string,
  options: AuthOptions = {},
): Promise<boolean | null> {
  try {
    const config =
      cachedConfig(server, options) ?? (await fetchServerConfig(server, options.fetch));
    const anon = createClient(config.apiUrl, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      ...(options.fetch ? { global: { fetch: options.fetch } } : {}),
    });
    const { data, error } = await anon.rpc('device_revoked', { p_device: deviceId });
    return error || typeof data !== 'boolean' ? null : data;
  } catch {
    return null;
  }
}
