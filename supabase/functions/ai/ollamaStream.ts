// Streaming calls to Ollama (NDJSON bodies). No Deno APIs, so vitest can import it.
import { OllamaError, callOllama } from './embed.ts';
import { StreamError } from './sse.ts';

const SHOW_MS = 2000;
// Ollama may cold-load a big model on a shared server first; the public proxy only needs bytes
// leaving the function, which `searched` and the pings provide.
export const FIRST_BYTE_MS = 90_000;

/** POSTs `body` and returns the response stream once Ollama has started answering. */
export async function postStream(
  base: string,
  path: string,
  body: unknown,
  signal: AbortSignal,
  firstByteMs: number,
  notFound: 'model_missing' | 'not_found',
): Promise<ReadableStream<Uint8Array>> {
  if (!/^https?:\/\//.test(base)) throw new StreamError('ollama_unreachable');
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), firstByteMs);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, late.signal]),
    }).catch(() => {
      throw new StreamError(late.signal.aborted ? 'timeout' : 'ollama_unreachable');
    });
    if (!res.ok || !res.body) {
      await res.body?.cancel().catch(() => {});
      throw new StreamError(res.status === 404 ? notFound : 'server_error', `ollama ${res.status}`);
    }
    return res.body;
  } finally {
    clearTimeout(timer);
  }
}

/** Whether /api/show lists `thinking` and `tools`; a missing model is model_missing, no answer unreachable. */
export async function modelCaps(
  base: string,
  model: string,
): Promise<{ thinks: boolean; tools: boolean }> {
  try {
    const show = await callOllama(base, '/api/show', SHOW_MS, { model });
    const caps = (show as { capabilities?: unknown } | null)?.capabilities;
    const has = (c: string) => Array.isArray(caps) && caps.includes(c);
    return { thinks: has('thinking'), tools: has('tools') };
  } catch (e) {
    if (e instanceof OllamaError && e.httpStatus === 404) throw new StreamError('model_missing');
    const down = e instanceof OllamaError && e.httpStatus === null;
    throw new StreamError(down ? 'ollama_unreachable' : 'server_error');
  }
}
