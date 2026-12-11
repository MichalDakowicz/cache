import { buildTsq, headingLine, shapePieces, snippetOf, type Item, type PieceRow } from './askText.ts';
import type { AskRequest } from './askRequest.ts';
import { queryText } from './chunk.ts';
import { serverError, type Ctx } from './ctx.ts';
import { embedQuery } from './embed.ts';
import { parseEmbeddings, vectorLiteral, type Settings } from './lib.ts';

// Longer than a Ctrl K search may wait: an answer is worth a slower first step.
const QUERY_EMBED_MS = 3000;
// The meaning half only needs the start of a long question.
const EMBED_CHARS = 1000;

export type Source = {
  n: number;
  kind: 'note' | 'doc';
  id: string;
  title: string;
  heading: string;
  snippet: string;
  line: number | null;
};

/** The best pieces for the question; `meaning` is false when only words could be used. */
export async function retrieve(
  ctx: Ctx,
  settings: Settings,
  req: AskRequest,
  lim: number,
): Promise<{ pieces: PieceRow[]; meaning: boolean }> {
  const payload = await embedQuery(
    ctx.ollama,
    settings.searchModel,
    queryText(req.q.slice(0, EMBED_CHARS)),
    QUERY_EMBED_MS,
    ctx.keep,
  );
  const vec = payload === null ? null : parseEmbeddings(payload, 1);
  const prefer = req.about && 'id' in req.about ? req.about : null;
  const run = (qvec: string | null) =>
    ctx.db.rpc('ai_pieces', {
      q: buildTsq(req.q),
      lim,
      ...(qvec === null ? {} : { qvec }),
      ...(prefer ? { prefer_kind: prefer.kind, prefer_id: prefer.id } : {}),
      ...(req.workspace ? { p_workspace: req.workspace } : {}),
    });
  const qvec = vec ? vectorLiteral(vec[0]!) : null;
  let res = await run(qvec);
  let meaning = qvec !== null;
  if (res.error && qvec !== null) {
    res = await run(null);
    meaning = false;
  }
  if (res.error) throw serverError(res.error.code ?? null);
  return { pieces: shapePieces(res.data), meaning };
}

/** The sources as the client sees them; a doc's line comes from its heading in the doc body. */
export async function describe(ctx: Ctx, items: Item[]): Promise<Source[]> {
  const best = items.map((i) => i.pieces[0]!);
  const docIds = [...new Set(best.filter((p) => p.kind === 'doc' && p.heading).map((p) => p.id))];
  const bodies = new Map<string, string>();
  if (docIds.length > 0) {
    const res = await ctx.db.from('docs').select('id, body').in('id', docIds);
    if (res.error) throw serverError(res.error.code ?? null);
    for (const d of res.data ?? []) bodies.set(d.id as string, String(d.body ?? ''));
  }
  return best.map((p, i) => ({
    n: i + 1,
    kind: p.kind,
    id: p.id,
    title: p.title,
    heading: p.heading,
    snippet: snippetOf(p.content),
    line: p.kind === 'doc' ? headingLine(bodies.get(p.id) ?? '', p.heading) : null,
  }));
}
