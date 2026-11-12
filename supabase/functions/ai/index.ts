import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { ASK_CAP, opAsk } from './ask.ts';
import { MAX_ASK_BODY, parseNewRequest, type NewRequest } from './askRequest.ts';
import { deadlineFrom } from './budget.ts';
import { HttpError, type Ctx } from './ctx.ts';
import { readCapped } from './body.ts';
import { catchUp, embedRow } from './indexing.ts';
import * as lib from './lib.ts';
import { normalizeBase, parseRequest, type Request } from './lib.ts';
import { opModels } from './models.ts';
import { PULL_CAP, opPull } from './pull.ts';
import { keepAlive } from './runtime.ts';
import { opSearch, opWarm } from './search.ts';
import { sseResponse } from './sse.ts';
import { opSettings, opStatus } from './status.ts';

const MAX_BODY = 8 * 1024;
const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('AI_ORIGIN') ?? '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  Vary: 'Origin',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

function run(ctx: Ctx, req: Request): Promise<unknown> {
  switch (req.op) {
    case 'status':
      return opStatus(ctx);
    case 'warm':
      return Promise.resolve(opWarm(ctx));
    case 'embed':
      return embedRow(ctx, req.kind, req.id);
    case 'catchup':
      return catchUp(ctx, req.limit);
    case 'search':
      return opSearch(ctx, req);
    case 'settings':
      return opSettings(ctx, req);
  }
}

async function runNew(ctx: Ctx, req: NewRequest, signal: AbortSignal): Promise<Response> {
  switch (req.op) {
    case 'models':
      return json(await opModels(ctx.ollama));
    case 'ask':
      return sseResponse(CORS, 'ask', signal, ASK_CAP, opAsk(ctx, req));
    case 'pull':
      return sseResponse(CORS, 'pull', signal, PULL_CAP, opPull(ctx.ollama, req.name));
  }
}

Deno.serve(async (req) => {
  const startedAt = Date.now();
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

  // The header can lie, so the read is capped too.
  const declared = Number(req.headers.get('content-length') ?? 0);
  const text = declared > MAX_ASK_BODY ? null : await readCapped(req.body, MAX_ASK_BODY);
  if (text === null) return json({ error: 'bad_request' }, 400);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const parsed = parseRequest(body);
  const next = parsed ? null : parseNewRequest(body, lib);
  const op = parsed?.op ?? next?.op;
  // Only Ask carries a conversation; every other op stays at the small limit.
  if (!op || (op !== 'ask' && new TextEncoder().encode(text).length > MAX_BODY)) {
    return json({ error: 'bad_request' }, 400);
  }

  try {
    const ctx: Ctx = {
      db,
      ollama: normalizeBase(Deno.env.get('OLLAMA_URL') ?? ''),
      deadline: deadlineFrom(startedAt),
      keep: keepAlive,
    };
    if (next) return await runNew(ctx, next, req.signal);
    return json(await run(ctx, parsed!));
  } catch (e) {
    // Only the op and an error code are logged: never note text, queries or vectors.
    const err = e instanceof HttpError ? e : null;
    console.error(`ai ${op} failed`, err?.log ?? err?.code ?? 'unexpected');
    return err ? json({ error: err.code }, err.status) : json({ error: 'server_error' }, 500);
  }
});
