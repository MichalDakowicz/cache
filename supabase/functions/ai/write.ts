import { parseChatLine } from './chatLine.ts';
import type { Ctx } from './ctx.ts';
import { CHAT_KEEP_ALIVE } from './embed.ts';
import { readLines } from './ndjson.ts';
import { FIRST_BYTE_MS, postStream } from './ollamaStream.ts';
import type { Message } from './prompt.ts';
import { StreamError, type Send } from './sse.ts';

export type Write = {
  model: string;
  contextK: number;
  think: boolean | 'low' | 'high' | undefined;
  messages: Message[];
};

/** Streams the model's answer as `think` and `token` events and ends with `done`. */
export async function streamAnswer(ctx: Ctx, w: Write, send: Send, signal: AbortSignal): Promise<void> {
  const body = await postStream(
    ctx.ollama,
    '/api/chat',
    {
      model: w.model,
      messages: w.messages,
      stream: true,
      keep_alive: CHAT_KEEP_ALIVE,
      options: { num_ctx: w.contextK * 1024 },
      ...(w.think === undefined ? {} : { think: w.think }),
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
    if (line.think !== undefined && w.think !== false && w.think !== undefined) {
      send({ t: 'think', d: line.think });
    }
    if (line.token !== undefined) send({ t: 'token', d: line.token });
    if (line.done) {
      send({ t: 'done' });
      return;
    }
  }
  throw new StreamError('server_error', 'ollama stream ended');
}
