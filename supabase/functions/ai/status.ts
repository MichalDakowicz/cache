import { HttpError, loadSettings, rows, serverError, unreachable, type Ctx } from './ctx.ts';
import {
  shapeIndex,
  shapeSettings,
  usableForSearch,
  type ChatModel,
  type EmbedModel,
  type Request,
  type Settings,
} from './lib.ts';
import { isReachable, listModels } from './ollama.ts';

export async function opStatus(ctx: Ctx) {
  const [settings, counts, reachable] = await Promise.all([
    loadSettings(ctx),
    ctx.db.rpc('ai_index_counts'),
    isReachable(ctx.ollama),
  ]);
  const models = reachable
    ? await listModels(ctx.ollama)
    : { chat: [] as ChatModel[], embed: [] as EmbedModel[] };
  return {
    reachable,
    address: ctx.ollama,
    chatModels: models.chat,
    embedModels: models.embed,
    settings,
    index: shapeIndex(rows(counts)),
  };
}

export async function opSettings(
  ctx: Ctx,
  req: Extract<Request, { op: 'settings' }>,
): Promise<{ settings: Settings }> {
  const patch: Record<string, string | number> = {};
  if (req.chatModel !== null || req.searchModel !== null) {
    const models = await listModels(ctx.ollama);
    // With no model listed there is nothing to check the names against.
    if (models.chat.length === 0 && models.embed.length === 0) throw unreachable();
    if (req.chatModel !== null) {
      if (!models.chat.some((m) => m.name === req.chatModel)) throw new HttpError(400, 'bad_request');
      patch.chat_model = req.chatModel;
    }
    if (req.searchModel !== null) {
      if (!models.embed.some((m) => m.name === req.searchModel && usableForSearch(m))) {
        throw new HttpError(400, 'bad_request');
      }
      patch.search_model = req.searchModel;
    }
  }
  if (req.contextK !== null) patch.context_k = req.contextK;
  if (Object.keys(patch).length === 0) return { settings: await loadSettings(ctx) };

  const res = await ctx.db
    .from('ai_settings')
    .update(patch)
    .eq('id', true)
    .select('chat_model, context_k, search_model')
    .maybeSingle();
  const settings = shapeSettings(res.data);
  if (res.error || !settings) throw serverError(res.error?.code ?? 'settings');
  return { settings };
}
