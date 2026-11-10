import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { extractTitle, isBlockedHostname, isBlockedIp, parseHttpUrl } from './lib.ts';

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

async function resolvesPublic(host: string): Promise<boolean> {
  if (isBlockedHostname(host)) return false;
  if (host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host)) return !isBlockedIp(host);
  const ips: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try {
      ips.push(...(await Deno.resolveDns(host, type)));
    } catch {
      // no record of this type
    }
  }
  return ips.length > 0 && !ips.some(isBlockedIp);
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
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
  return new TextDecoder('utf-8', { fatal: false }).decode(all);
}

async function fetchTitle(start: URL): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5000);
  try {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!(await resolvesPublic(url.hostname))) return null;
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
        if (!next) return null;
        url = next;
        continue;
      }
      const type = (res.headers.get('content-type') ?? '').toLowerCase();
      if (!res.ok || !type.includes('text/html')) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      return extractTitle(await readCapped(res));
    }
    return null;
  } catch {
    return null;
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

  const known = await db.from('link_titles').select('title').eq('url', parsed.href).maybeSingle();
  if (known.data) return json({ title: known.data.title ?? null });

  const title = await fetchTitle(parsed);
  await db.from('link_titles').upsert({ url: parsed.href, title, fetched_at: new Date().toISOString() });
  return json({ title });
});
