import { getClient } from '../auth';
import { ApiError } from '../request';
import { toApiError, type Thrown } from './error';
import { SseParser } from './sse';

const isAbort = (e: unknown): boolean => (e as { name?: unknown } | null)?.name === 'AbortError';
const abortError = (): Error => new DOMException('Aborted', 'AbortError');

async function open(body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
  // No `timeout` option: Stop must be the only thing that cuts the stream short.
  const { data, error } = await getClient().functions.invoke('ai', { body, signal });
  if (error) {
    if (signal.aborted || isAbort((error as Thrown).context)) throw abortError();
    throw await toApiError(error as Thrown);
  }
  const response = data as Response | null;
  if (!response?.body) throw new ApiError('The server did not stream an answer', 0, '');
  return response;
}

/**
 * Calls an SSE op of the `ai` function and yields its events. Events whose `t` is not in `known`
 * are dropped. A stream that ends without `done` or `error` throws ApiError status 0; an abort
 * throws an AbortError.
 */
export async function* streamOp<E extends { t: string }>(
  body: Record<string, unknown>,
  signal: AbortSignal,
  known: ReadonlySet<string>,
): AsyncGenerator<E> {
  const reader = (await open(body, signal)).body!.getReader();
  const decoder = new TextDecoder();
  const parser = new SseParser();
  try {
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (e) {
        if (signal.aborted || isAbort(e)) throw abortError();
        throw new ApiError(e instanceof Error ? e.message : 'Connection lost', 0, '');
      }
      if (chunk.done) break;
      for (const payload of parser.push(decoder.decode(chunk.value, { stream: true }))) {
        let event: unknown;
        try {
          event = JSON.parse(payload);
        } catch {
          continue;
        }
        const t = (event as { t?: unknown } | null)?.t;
        if (typeof t !== 'string' || !known.has(t)) continue;
        yield event as E;
        // `approve` ends an ask stream like `done`: the run is paused on the owner's answer
        if (t === 'done' || t === 'error' || t === 'continue' || t === 'approve') return;
      }
    }
    if (signal.aborted) throw abortError();
    throw new ApiError('The stream ended early', 0, '');
  } finally {
    reader.cancel().catch(() => undefined);
  }
}
