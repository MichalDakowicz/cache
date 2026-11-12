import type { AskRequest } from './askRequest.ts';
import { MAX_SOURCES, fitPieces, groupItems, planWindow, sourceChars } from './askText.ts';
import { thinkOption } from './chatLine.ts';
import { loadSettings, serverError, type Ctx } from './ctx.ts';
import { canThink } from './ollamaStream.ts';
import { buildMessages, escapeMarkup, systemText } from './prompt.ts';
import { describe, retrieve } from './retrieve.ts';
import type { Send } from './sse.ts';
import { streamAnswer } from './write.ts';

// The edge router kills a worker after 400 s of wall clock; end the stream a little before.
export const ASK_CAP = { ms: 380_000, event: { t: 'error', code: 'timeout' } as Record<string, unknown> };
// Find asks for more pieces than it shows so that several pieces of one note do not crowd it out.
const FIND_PIECES = 24;

export async function indexTotal(ctx: Ctx): Promise<number> {
  const res = await ctx.db.rpc('ai_index_total');
  if (res.error) throw serverError(res.error.code ?? null);
  return typeof res.data === 'number' ? res.data : 0;
}

export const opAsk = (ctx: Ctx, req: AskRequest) => async (send: Send, signal: AbortSignal) => {
  send({ t: 'searched', total: await indexTotal(ctx) });
  const settings = await loadSettings(ctx);
  const model = req.model ?? settings.chatModel;
  const contextK = req.contextK ?? settings.contextK;
  const found = await retrieve(ctx, settings, req, req.mode === 'find' ? FIND_PIECES : MAX_SOURCES);
  const size = (s: string) => escapeMarkup(s).length;
  const win = planWindow(
    contextK,
    Math.max(systemText(MAX_SOURCES).length, systemText(0).length) + req.q.length,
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

  const thinks = await canThink(ctx.ollama, model);
  const think = thinkOption(req.think, model, thinks);
  send({ t: 'writing', model });
  await streamAnswer(
    ctx,
    {
      model,
      contextK,
      think,
      messages: buildMessages({ q: req.q, history: win.history, sources: items, aboutText: win.aboutText }),
    },
    send,
    signal,
  );
};
