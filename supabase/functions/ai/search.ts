import { scopeArgs } from './askRequest.ts';
import { ollamaDeadline } from './budget.ts';
import { queryText } from './chunk.ts';
import { loadSettings, serverError, type Ctx } from './ctx.ts';
import { embedQuery, warmModel } from './embed.ts';
import { parseEmbeddings, searchPlan, vectorLiteral, type Request } from './lib.ts';

// How long the meaning half may take before the search falls back to words only.
const QUERY_EMBED_MS = 800;

export async function opSearch(ctx: Ctx, req: Extract<Request, { op: 'search' }>) {
  const plan = searchPlan(req.q, req.tsq);
  if (plan.empty) return { meaning: false, results: [] };

  let qvec: string | null = null;
  if (plan.meaning) {
    const settings = await loadSettings(ctx);
    const payload = await embedQuery(
      ctx.ollama,
      settings.searchModel,
      queryText(req.q),
      QUERY_EMBED_MS,
      ctx.keep,
      ollamaDeadline(ctx.deadline),
    );
    const vec = payload === null ? null : parseEmbeddings(payload, 1);
    if (vec) qvec = vectorLiteral(vec[0]!);
  }

  const run = (vector: string | null) =>
    ctx.db.rpc('search_all', {
      q: req.tsq,
      lim: req.lim,
      ...(vector === null ? {} : { qvec: vector }),
      ...scopeArgs(req),
    });
  let res = await run(qvec);
  let meaning = qvec !== null;
  if (res.error && qvec !== null) {
    res = await run(null);
    meaning = false;
  }
  if (res.error) throw serverError(res.error.code ?? null);
  return { meaning, results: res.data ?? [] };
}

/** Answers at once and loads the search model in the background; never an error. */
export function opWarm(ctx: Ctx): Record<string, never> {
  ctx.keep(
    (async () => {
      const settings = await loadSettings(ctx);
      await warmModel(ctx.ollama, settings.searchModel, ollamaDeadline(ctx.deadline));
    })(),
  );
  return {};
}
