import { classifyEmbedFailure, ollamaDeadline, startedWithFullBudget } from './budget.ts';
import { stripImageTokens } from '../_shared/imageTokens.ts';
import { chunkText, documentText } from './chunk.ts';
import { loadSettings, rows, serverError, unreachable, type Ctx } from './ctx.ts';
import { EMBED_BATCH, embedBatches } from './embed.ts';
import { parseEmbeddings, pendingOf, vectorLiteral, type Kind } from './lib.ts';
import { embedOne, vectorsFor, type Done, type Source } from './rowEmbed.ts';
import { sweep } from './sweep.ts';

// Ollama calls end before the margin the database needs to record the outcome.
const expired = (ctx: Ctx) => Date.now() >= ollamaDeadline(ctx.deadline);

async function embedRowOnce(ctx: Ctx, kind: Kind, id: string) {
  const settings = await loadSettings(ctx);
  const fullBudget = startedWithFullBudget(ctx.deadline - Date.now());
  const out = await embedOne(kind, id, {
    rpc: (fn, args) => ctx.db.rpc(fn, args),
    source: async () =>
      (rows(await ctx.db.rpc('ai_source', { p_kind: kind, p_id: id })) as Source[])[0],
    model: settings.searchModel,
    // an image is its caption to the AI, never its token
    pieces: (title, body) => chunkText(title, stripImageTokens(body)),
    text: documentText,
    literal: vectorLiteral,
    vectors: (texts) =>
      vectorsFor(texts, {
        embed: (t) =>
          embedBatches(ctx.ollama, settings.searchModel, t, ollamaDeadline(ctx.deadline)),
        parse: parseEmbeddings,
        expired: () => expired(ctx),
        classify: classifyEmbedFailure,
        batch: EMBED_BATCH,
      }),
    fullBudget,
  });
  if (out === 'down') throw unreachable();
  return out;
}

export async function embedRow(ctx: Ctx, kind: Kind, id: string): Promise<Done> {
  const out = await embedRowOnce(ctx, kind, id);
  // A row that cannot be embedded is a server error for this one call; its text is never in it.
  if (out === 'failed') throw serverError('row_failed');
  return out ?? { chunks: 0, skipped: true };
}

export async function catchUp(
  ctx: Ctx,
  limit: number,
): Promise<{ embedded: number; remaining: number }> {
  const stale = rows(await ctx.db.rpc('ai_stale', { lim: limit })) as { kind: Kind; id: string }[];
  const embedded = await sweep(
    stale,
    (r) => embedRowOnce(ctx, r.kind, r.id),
    () => expired(ctx),
  );
  return { embedded, remaining: pendingOf(rows(await ctx.db.rpc('ai_index_counts'))) };
}
