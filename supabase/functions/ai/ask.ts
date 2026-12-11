import type { AskRequest } from './askRequest.ts';
import { MAX_SOURCES, fitPieces, groupItems, planWindow, sourceChars } from './askText.ts';
import { STREAM_CAP_MS } from './budget.ts';
import { thinkOption } from './chatLine.ts';
import { loadSettings, serverError, type Ctx, type StoredSettings } from './ctx.ts';
import { modelCaps } from './ollamaStream.ts';
import { buildMessages, escapeMarkup, systemText } from './prompt.ts';
import { describe, retrieve } from './retrieve.ts';
import type { Send } from './sse.ts';
import { answerWithTools, offerTools, type ToolKit } from './toolRun.ts';
import { streamAnswer } from './write.ts';

export const ASK_CAP = { ms: STREAM_CAP_MS, event: { t: 'error', code: 'timeout' } as Record<string, unknown> };
// Find asks for more pieces than it shows so that several pieces of one note do not crowd it out.
const FIND_PIECES = 24;

export async function indexTotal(ctx: Ctx, workspace?: string): Promise<number> {
  const res = await ctx.db.rpc('ai_index_total', workspace ? { p_workspace: workspace } : {});
  if (res.error) throw serverError(res.error.code ?? null);
  return typeof res.data === 'number' ? res.data : 0;
}

export const opAsk = (ctx: Ctx, req: AskRequest) => async (send: Send, signal: AbortSignal) => {
  send({ t: 'searched', total: await indexTotal(ctx, req.workspace) });
  const settings = await loadSettings(ctx);
  const model = req.model ?? settings.chatModel;
  const contextK = req.contextK ?? settings.contextK;
  const { kit, caps } = await offerTools(ctx, req, model, contextK, signal, () => {});
  try {
    await answer(ctx, req, { model, contextK, kit, caps }, settings, send, signal);
  } finally {
    kit?.close();
  }
};

type Plan = { model: string; contextK: number; kit: ToolKit | null; caps: { thinks: boolean } | null };

async function answer(
  ctx: Ctx,
  req: AskRequest,
  { model, contextK, kit, caps }: Plan,
  settings: StoredSettings,
  send: Send,
  signal: AbortSignal,
): Promise<void> {
  const found = await retrieve(ctx, settings, req, req.mode === 'find' ? FIND_PIECES : MAX_SOURCES);
  const size = (s: string) => escapeMarkup(s).length;
  const win = planWindow(
    contextK,
    Math.max(systemText(MAX_SOURCES, !!kit).length, systemText(0, !!kit).length) +
      req.q.length +
      (kit?.defsChars ?? 0),
    req.about && 'text' in req.about ? req.about.text : null,
    req.history,
    sourceChars(found.pieces, size),
    size,
  );
  const pieces = req.mode === 'ask' ? fitPieces(found.pieces, win.sourceChars, size) : found.pieces;
  const items = groupItems(pieces, MAX_SOURCES);
  send({ t: 'sources', items: await describe(ctx, items), meaning: found.meaning });
  if (req.mode === 'find') {
    send({ t: 'done' });
    return;
  }

  const thinks = (caps ?? (await modelCaps(ctx.ollama, model))).thinks;
  const think = thinkOption(req.think, model, thinks);
  send({ t: 'writing', model });
  const messages = buildMessages({
    q: req.q,
    history: win.history,
    sources: items,
    aboutText: win.aboutText,
    tools: !!kit,
  });
  if (kit) {
    await answerWithTools(
      kit,
      { mode: 'ask', model, contextK, think, messages, nextN: items.length + 1, resume: null },
      send,
      signal,
    );
    return;
  }
  await streamAnswer(ctx, { model, contextK, think, messages }, send, signal);
}
