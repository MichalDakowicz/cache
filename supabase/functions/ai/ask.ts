import type { AskRequest } from './askRequest.ts';
import { MAX_SOURCES, fitPieces, onePerItem, sourceBudget } from './askText.ts';
import { parseChatLine, thinkOption } from './chatLine.ts';
import { loadSettings, serverError, type Ctx } from './ctx.ts';
import { CHAT_KEEP_ALIVE } from './embed.ts';
import { readLines } from './ndjson.ts';
import { FIRST_BYTE_MS, canThink, postStream } from './ollamaStream.ts';
import { buildMessages } from './prompt.ts';
import { describe, retrieve } from './retrieve.ts';
import { StreamError, type Send } from './sse.ts';

export const ASK_CAP_MS = 10 * 60_000;
// Find asks for more pieces than it shows so that several pieces of one note do not crowd it out.
const FIND_PIECES = 24;

async function indexTotal(ctx: Ctx): Promise<number> {
  const res = await ctx.db.rpc('ai_index_total');
  if (res.error) throw serverError(res.error.code ?? null);
  return typeof res.data === 'number' ? res.data : 0;
}

export const opAsk = (ctx: Ctx, req: AskRequest) => async (send: Send, signal: AbortSignal) => {
  send({ t: 'searched', total: await indexTotal(ctx) });
  const settings = await loadSettings(ctx);
  const model = req.model ?? settings.chatModel;
  const contextK = req.contextK ?? settings.contextK;
  const aboutText = req.about && 'text' in req.about ? req.about.text : null;

  const found = await retrieve(ctx, settings, req, req.mode === 'find' ? FIND_PIECES : MAX_SOURCES);
  let pieces = found.pieces;
  if (req.mode === 'find') pieces = onePerItem(pieces, MAX_SOURCES);
  else {
    const used = req.history.reduce((n, t) => n + t.q.length + t.a.length, req.q.length) + (aboutText?.length ?? 0);
    pieces = fitPieces(pieces, sourceBudget(contextK, used));
  }
  send({ t: 'sources', items: await describe(ctx, pieces), meaning: found.meaning });
  if (req.mode === 'find') {
    send({ t: 'done' });
    return;
  }

  const thinks = await canThink(ctx.ollama, model);
  const think = thinkOption(req.think, model, thinks);
  send({ t: 'writing', model });
  const body = await postStream(
    ctx.ollama,
    '/api/chat',
    {
      model,
      messages: buildMessages({ q: req.q, history: req.history, sources: pieces, aboutText }),
      stream: true,
      keep_alive: CHAT_KEEP_ALIVE,
      options: { num_ctx: contextK * 1024 },
      ...(think === undefined ? {} : { think }),
    },
    signal,
    FIRST_BYTE_MS,
    'model_missing',
  );
  for await (const raw of readLines(body)) {
    const line = parseChatLine(raw);
    if (!line) continue;
    if (line.error !== undefined) {
      throw new StreamError(/not found/i.test(line.error) ? 'model_missing' : 'server_error', 'ollama error line');
    }
    if (line.think !== undefined && think !== false && think !== undefined) send({ t: 'think', d: line.think });
    if (line.token !== undefined) send({ t: 'token', d: line.token });
    if (line.done) {
      send({ t: 'done' });
      return;
    }
  }
  throw new StreamError('server_error', 'ollama stream ended');
};
