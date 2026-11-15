import type { Message } from '../../../../supabase/functions/ai/prompt';
import { OwnFailed, OwnUnreachable, ownChatStream } from './own/client';
import type { AskEvent } from './types';

/** How long the model stays loaded after an answer, as on the server. */
const KEEP_ALIVE = '10m';

export interface LocalWriter {
  /** Where this computer's Ollama listens. */
  url: string;
  model: string;
  contextK: number;
  /** Ollama's `think` option; undefined for a model that cannot think. */
  think: boolean | 'low' | 'high' | undefined;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Streams the model's answer from this computer's Ollama as the same `think` and `token` events the
 * server sends, ending with `done` or `error`. A stop (the signal) throws instead. Nothing is logged.
 */
export async function streamLocal(
  w: LocalWriter,
  messages: Message[],
  send: (e: AskEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  let ended = false;
  const end = (e: AskEvent) => {
    if (ended) return;
    ended = true;
    send(e);
  };
  const body = {
    model: w.model,
    messages,
    keep_alive: KEEP_ALIVE,
    options: { num_ctx: w.contextK * 1024 },
    ...(w.think === undefined ? {} : { think: w.think }),
  };
  try {
    await ownChatStream(w.url, body, {
      signal,
      onLine: (line) => {
        if (ended) return;
        if (typeof line.error === 'string') {
          return end({
            t: 'error',
            code: /not found/i.test(line.error) ? 'model_missing' : 'server_error',
          });
        }
        const m = isRecord(line.message) ? line.message : {};
        if (typeof m.thinking === 'string' && m.thinking !== '' && w.think) {
          send({ t: 'think', d: m.thinking });
        }
        if (typeof m.content === 'string' && m.content !== '') send({ t: 'token', d: m.content });
        if (line.done === true) end({ t: 'done' });
      },
    });
  } catch (e) {
    if (signal.aborted) throw e;
    if (e instanceof OwnUnreachable) end({ t: 'error', code: 'ollama_unreachable' });
    else
      end({
        t: 'error',
        code: e instanceof OwnFailed && e.status === 404 ? 'model_missing' : 'server_error',
      });
    return;
  }
  end({ t: 'error', code: 'server_error' });
}
