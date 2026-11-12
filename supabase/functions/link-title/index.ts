import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { guardedGet } from '../_shared/guarded.ts';
import { decodeHtml, extractTitle, isHtmlType } from '../_shared/html.ts';
import { parseHttpUrl } from '../_shared/ssrf.ts';
import { isKnownRow } from './lib.ts';

const MAX_BYTES = 256 * 1024;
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

async function fetchTitle(start: URL): Promise<Outcome> {
  const page = await guardedGet(start, {
    ms: 5000,
    maxBytes: MAX_BYTES,
    userAgent: 'Cache link titles',
    accept: 'text/html',
    wants: isHtmlType,
  });
  if (!page) return FAILED;
  const title = isHtmlType(page.type) ? extractTitle(decodeHtml(page.bytes, page.type)) : null;
  return { kind: 'ok', title };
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
