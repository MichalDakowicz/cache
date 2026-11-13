import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { ASK_CAP, opAsk } from './ask.ts';
import { MAX_RESEARCH_BODY, bodyLimit, parseNewRequest, type NewRequest } from './askRequest.ts';
import { deadlineFrom } from './budget.ts';
import { HttpError, type Ctx } from './ctx.ts';
import { readCapped } from './body.ts';
import { catchUp, embedRow } from './indexing.ts';
import { opMcpTools } from './mcpOp.ts';
import * as lib from './lib.ts';
import { normalizeBase, parseRequest, type Request } from './lib.ts';
import { refuseKeptOut } from './refuse.ts';
import { opModels } from './models.ts';
import { PULL_CAP, opPull } from './pull.ts';
import { RESEARCH_MS, researchApproval, researchRun } from './research.ts';
import { keepAlive } from './runtime.ts';
import { opSearch, opWarm } from './search.ts';
import { sseResponse } from './sse.ts';
import { opSettings, opStatus } from './status.ts';
import { continueRun } from './toolRun.ts';
import { pendingStore } from './toolStore.ts';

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
    case 'mcp_tools':
      return json(await opMcpTools(ctx, req, signal));
    case 'ask': {
      if (req.approval && req.mode === 'research') {
        const research = researchApproval(ctx, req);
        return sseResponse(CORS, 'ask', signal, { ms: RESEARCH_MS, event: research.capEvent }, research.run);
      }
      if (req.approval) return sseResponse(CORS, 'ask', signal, ASK_CAP, continueRun(ctx, req, () => {}));
      await refuseKeptOut(ctx, req.about);
      if (req.mode !== 'research') return sseResponse(CORS, 'ask', signal, ASK_CAP, opAsk(ctx, req));
      const research = researchRun(ctx, req);
      return sseResponse(CORS, 'ask', signal, { ms: RESEARCH_MS, event: research.capEvent }, research.run);
    }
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
  const text = declared > MAX_RESEARCH_BODY ? null : await readCapped(req.body, MAX_RESEARCH_BODY);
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
  // Only Ask carries a conversation (Research also its sources); every other op stays small.
  const bytes = new TextEncoder().encode(text).length;
  if (!op || (op !== 'ask' && bytes > MAX_BODY) || (next?.op === 'ask' && bytes > bodyLimit(next))) {
    return json({ error: 'bad_request' }, 400);
  }

  try {
    const ctx: Ctx = {
      db,
      ollama: normalizeBase(Deno.env.get('OLLAMA_URL') ?? ''),
      searx: normalizeBase(Deno.env.get('SEARXNG_URL') ?? ''),
      deadline: deadlineFrom(startedAt),
      keep: keepAlive,
      started: startedAt,
      pending: pendingStore,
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
