import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import {
  decodeHtml,
  extractTitle,
  isBlockedHostname,
  isBlockedIp,
  isHtmlType,
  isKnownRow,
  parseHttpUrl,
} from './lib.ts';

const MAX_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;
const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('LINK_TITLE_ORIGIN') ?? '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  Vary: 'Origin',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

// `ok` means the page loaded (2xx), so a missing title is a real answer worth remembering.
// `failed` covers refusals, network errors, timeouts and non-2xx: nothing is stored for those.
type Outcome = { kind: 'ok'; title: string | null } | { kind: 'failed' };
const FAILED: Outcome = { kind: 'failed' };

function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error('deadline'));
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/** Public addresses for the host, or null when the host is refused or does not resolve. */
async function resolvePublic(host: string, signal: AbortSignal): Promise<string[] | null> {
  if (isBlockedHostname(host)) return null;
  if (host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host)) {
    return isBlockedIp(host) ? null : [host.replace(/^\[|\]$/g, '')];
  }
  const ips: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try {
      ips.push(...(await withDeadline(Deno.resolveDns(host, type), signal)));
    } catch {
      if (signal.aborted) return null;
    }
  }
  return ips.length > 0 && !ips.some(isBlockedIp) ? ips : null;
}

async function readCapped(res: Response): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  const all = new Uint8Array(Math.min(size, MAX_BYTES));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, all.length - at);
    all.set(part, at);
    at += part.length;
  }
  return all;
}

async function fetchTitle(start: URL): Promise<Outcome> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5000);
  try {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const vetted = await resolvePublic(url.hostname, ctl.signal);
      if (!vetted) return FAILED;

      // DNS rebinding: fetch resolves the name again on its own and cannot be pinned to the vetted
      // address (https needs the certificate checked for the host name, and the edge runtime ignores a
      // custom Host header for http). So the answer is re-checked after the response (below) and,
      // properly, the container's egress should be restricted. A request may still reach a private
      // address; only its result is discarded.
      const res = await fetch(url, {
        redirect: 'manual',
        signal: ctl.signal,
        headers: { 'User-Agent': 'Cache link titles', Accept: 'text/html' },
      });

      const loc = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && loc) {
        await res.body?.cancel().catch(() => {});
        let next: URL | null = null;
        try {
          next = parseHttpUrl(new URL(loc, url).href);
        } catch {
          next = null;
        }
        if (!next) return FAILED;
        url = next;
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return FAILED;
      }
      const type = res.headers.get('content-type') ?? '';
      let title: string | null = null;
      if (isHtmlType(type)) title = extractTitle(decodeHtml(await readCapped(res), type));
      else await res.body?.cancel().catch(() => {});
      // Discard the answer if the host now points somewhere private.
      if (!(await resolvePublic(url.hostname, ctl.signal))) return FAILED;
      return { kind: 'ok', title };
    }
    return FAILED;
  } catch {
    return FAILED;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+/i.test(auth)) return json({ error: 'auth' }, 401);
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const owner = await db.rpc('cache_is_owner');
  if (owner.error) return json({ error: 'auth' }, 401);
  if (owner.data !== true) return json({ error: 'forbidden' }, 403);

  let body: { url?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'input' }, 400);
  }
  const parsed = parseHttpUrl(body?.url);
  if (!parsed) return json({ error: 'input' }, 400);

  // The stored key is exactly parsed.href (the canonical form the client looks up too).
  const known = await db
    .from('link_titles')
    .select('title, fetched_at')
    .eq('url', parsed.href)
    .maybeSingle();
  if (!known.error && isKnownRow(known.data)) return json({ title: known.data?.title ?? null });

  const outcome = await fetchTitle(parsed);
  if (outcome.kind === 'failed') return json({ title: null });
  try {
    // A failed write only means the next request fetches again.
    await db
      .from('link_titles')
      .upsert({ url: parsed.href, title: outcome.title, fetched_at: new Date().toISOString() });
  } catch {
    // ignore
  }
  return json({ title: outcome.title });
});
