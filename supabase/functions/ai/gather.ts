import type { Ctx } from './ctx.ts';
import { CHAT_KEEP_ALIVE, callOllama } from './embed.ts';
import { readPages, type Page } from './pages.ts';
import { planMessages, planMoreMessages, type Message } from './prompt.ts';
import { searchOnce } from './searchWeb.ts';
import type { Send } from './sse.ts';
import { gatherWith, type Gathered } from './webText.ts';

/** Resolves after `ms`, or at once when the request is aborted. */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

// The planner only writes a few short lines, but a cold model load on a shared Ollama is slow.
const PLAN_MS = 60_000;
const PLAN_TOKENS = 200;

export type GatherInput = {
  q: string;
  /** The earlier questions of the chat; never answers, notes or pasted context. */
  earlier: string[];
  model: string;
  /** The same window as the write-up, so the shared Ollama does not reload the model between them. */
  contextK: number;
  think: boolean | 'low' | 'high' | undefined;
  /** Epoch ms after which no new search or page fetch is started. */
  until: number;
};

/** The model's planned queries as JSON text; empty when it could not be asked in time. */
async function plan(
  ctx: Ctx,
  a: GatherInput,
  messages: Message[],
  signal: AbortSignal,
): Promise<string> {
  const ms = Math.min(PLAN_MS, a.until - Date.now());
  if (ms <= 0) return '';
  try {
    const res = await callOllama(
      ctx.ollama,
      '/api/chat',
      ms,
      {
        model: a.model,
        messages,
        stream: false,
        format: 'json',
        keep_alive: CHAT_KEEP_ALIVE,
        options: { num_ctx: a.contextK * 1024, num_predict: PLAN_TOKENS, temperature: 0 },
        ...(a.think === undefined ? {} : { think: a.think }),
      },
      signal,
    );
    const content = (res as { message?: { content?: unknown } } | null)?.message?.content;
    return typeof content === 'string' ? content : '';
  } catch {
    return '';
  }
}

/**
 * Searches (up to two rounds, five queries) and reads the best pages. Only the planned queries
 * leave for SearXNG and only the chosen result addresses are fetched; page text stays here.
 */
export function gather(
  ctx: Ctx,
  a: GatherInput,
  send: Send,
  signal: AbortSignal,
): Promise<Gathered<Page>> {
  return gatherWith<Page>(
    a.q,
    {
      planFirst: () => plan(ctx, a, planMessages(a.q, a.earlier), signal),
      planMore: (seen, room) =>
        plan(ctx, a, planMoreMessages(a.q, a.earlier, seen, room), signal),
      search: (q) => searchOnce(ctx.searx, q, signal),
      read: (picks) => readPages(picks, a.q, signal, a.until),
      expired: () => signal.aborted || Date.now() >= a.until,
      wait: (ms) => sleep(Math.min(ms, Math.max(0, a.until - Date.now())), signal),
    },
    send,
  );
}
