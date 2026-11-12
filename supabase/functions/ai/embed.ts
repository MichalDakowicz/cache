// Calls to Ollama, with no imports so vitest can load this file as it is.

// A cold model load on a shared server can take many seconds.
const EMBED_MS = 60_000;
export const EMBED_BATCH = 16;
// The server's Ollama unloads a model after a minute and holds one at a time; a long keep-alive
// spares the next keystroke a cold load.
export const KEEP_ALIVE = '30m';
// A chat model is big and the shared Ollama holds two models at once, so it is let go sooner.
export const CHAT_KEEP_ALIVE = '5m';

/** `httpStatus` is the HTTP status Ollama answered with, or null when it never answered. */
export class OllamaError extends Error {
  constructor(readonly httpStatus: number | null) {
    super('ollama');
  }
}

/** Never longer than `cap`, nor than the time left until `by` (epoch ms). */
const within = (cap: number, by: number): number => Math.max(0, Math.min(cap, by - Date.now()));

/** One JSON call to Ollama; throws an OllamaError on a timeout, a non-2xx answer or bad JSON. */
export async function callOllama(
  base: string,
  path: string,
  ms: number,
  body?: unknown,
  outer?: AbortSignal,
): Promise<unknown> {
  if (!/^https?:\/\//.test(base)) throw new OllamaError(null);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: outer ? AbortSignal.any([outer, ctl.signal]) : ctl.signal,
    }).catch(() => {
      throw new OllamaError(null);
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new OllamaError(res.status);
    }
    // A body cut by the timeout has no status to blame; an unreadable one from a 2xx does.
    return await res.json().catch(() => {
      throw new OllamaError(ctl.signal.aborted ? null : res.status);
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The promise's value, or null once `ms` have passed or it fails. The promise itself is left
 * running: its owner decides what happens to it.
 */
export function firstWithin<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    const done = (v: T | null) => {
      clearTimeout(timer);
      resolve(v);
    };
    p.then(done, () => done(null));
  });
}

/**
 * Raw /api/embed answers for the inputs, EMBED_BATCH at a time; the caller checks the vectors.
 * Null when `deadline` (epoch ms) passes before the last batch is sent; each call is cut at it.
 */
export async function embedBatches(
  base: string,
  model: string,
  inputs: string[],
  deadline: number,
): Promise<unknown[] | null> {
  const payloads: unknown[] = [];
  for (let i = 0; i < inputs.length; i += EMBED_BATCH) {
    if (deadline - Date.now() <= 0) return null;
    const input = inputs.slice(i, i + EMBED_BATCH);
    const body = { model, input, truncate: true, keep_alive: KEEP_ALIVE };
    payloads.push(await callOllama(base, '/api/embed', within(EMBED_MS, deadline), body));
  }
  return payloads;
}

/**
 * One query embedding payload, or null when Ollama is slower than `ms` or fails. A slow request
 * is not aborted: `keep` lets it finish so the model is loaded for the next query (until `by`).
 */
export function embedQuery(
  base: string,
  model: string,
  text: string,
  ms: number,
  keep: (p: Promise<unknown>) => void,
  by = Infinity,
): Promise<unknown> {
  const body = { model, input: [text], truncate: true, keep_alive: KEEP_ALIVE };
  const p = callOllama(base, '/api/embed', within(EMBED_MS, by), body).catch(() => null);
  keep(p);
  return firstWithin(p, ms);
}

/** Loads the search model into memory and keeps it there. */
export async function warmModel(base: string, model: string, by = Infinity): Promise<void> {
  await callOllama(base, '/api/embed', within(EMBED_MS, by), {
    model,
    input: ['warm'],
    keep_alive: KEEP_ALIVE,
  });
}
