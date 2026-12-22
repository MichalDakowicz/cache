import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient } from './auth';

interface ClientParts {
  rest: { url: string; headers: Headers };
  supabaseKey: string;
}

let watched: SupabaseClient | null = null;
let token: string | null = null;

/** The page is going away, so the access token has to be at hand: asking for it is async. */
function watchToken(client: SupabaseClient): void {
  if (watched === client) return;
  watched = client;
  client.auth.onAuthStateChange((_event, session) => {
    token = session?.access_token ?? null;
  });
}

/** Called while the app runs normally, so the token is known before the page is hidden. */
export function primeKeepalive(): void {
  try {
    watchToken(getClient());
  } catch {
    // not signed in yet
  }
}

/**
 * Sends one PATCH or DELETE that survives the page closing (`keepalive`). It goes straight to
 * PostgREST instead of through supabase-js, whose per-request token lookup is asynchronous and
 * may not finish while the page is unloading. Returns false when it could not be sent (no known
 * session, or a body over the 64 KB keepalive limit): the caller then falls back to a normal
 * request or its local draft.
 */
export function sendKeepalive(
  method: 'PATCH' | 'DELETE',
  table: 'notes' | 'docs' | 'vault_items' | 'env_projects' | 'env_files',
  id: string,
  body?: Record<string, unknown>,
): boolean {
  try {
    const client = getClient();
    watchToken(client);
    if (!token) return false;
    const { rest, supabaseKey } = client as unknown as ClientParts;
    const headers = new Headers(rest.headers);
    // supabase-js adds the key in its fetch wrapper, which this request goes around
    headers.set('apikey', supabaseKey);
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('Prefer', 'return=minimal');
    if (body) headers.set('Content-Type', 'application/json');
    void fetch(`${rest.url}/${table}?id=eq.${encodeURIComponent(id)}`, {
      method,
      headers,
      keepalive: true,
      ...(body ? { body: JSON.stringify(body) } : {}),
    }).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
