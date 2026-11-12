// Server-sent events over a ReadableStream. No Deno APIs, so vitest can import it.

export const PING_MS = 15_000;
export const PING = ': ping\n\n';

export type Send = (event: Record<string, unknown>) => void;
export type ErrorCode =
  | 'ollama_unreachable'
  | 'model_missing'
  | 'not_found'
  | 'timeout'
  | 'server_error';

/** `log` is a database error code, never text from a note, a question or an answer. */
export class StreamError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly log: string | null = null,
  ) {
    super(code);
  }
}

export const sseLine = (event: Record<string, unknown>): string => `data: ${JSON.stringify(event)}\n\n`;

type Run = (send: Send, signal: AbortSignal) => Promise<void>;

/**
 * A text/event-stream response that runs `run` and then closes. `signal` aborts when the client
 * leaves, the stream is cancelled or `cap.ms` passes (which ends the stream with `cap.event`);
 * the upstream fetches `run` made with it stop with it. `cap.event` may be a function, called when
 * the cap hits, for an event that depends on how far `run` got.
 */
export function sseResponse(
  headers: Record<string, string>,
  op: string,
  request: AbortSignal,
  cap: { ms: number; event: Record<string, unknown> | (() => Record<string, unknown>) },
  run: Run,
): Response {
  const ctl = new AbortController();
  const enc = new TextEncoder();
  let open = true;
  let timer: ReturnType<typeof setInterval> | undefined;
  let capTimer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    open = false;
    clearInterval(timer);
    clearTimeout(capTimer);
    ctl.abort();
  };
  request.addEventListener('abort', stop);

  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      const write = (s: string) => {
        if (open) c.enqueue(enc.encode(s));
      };
      let capped = false;
      timer = setInterval(() => write(PING), PING_MS);
      capTimer = setTimeout(() => {
        capped = true;
        ctl.abort();
      }, cap.ms);
      try {
        await run((e) => write(sseLine(e)), ctl.signal);
      } catch (e) {
        const err = e instanceof StreamError ? e : null;
        if (open) {
          // Only the op and an error code are logged: never a question, an answer or note text.
          const code: ErrorCode = err?.code ?? 'server_error';
          console.error(`ai ${op} ${capped ? 'capped' : 'failed'}`, capped ? null : (err?.log ?? code));
          write(sseLine(capped ? (typeof cap.event === 'function' ? cap.event() : cap.event) : { t: 'error', code }));
        }
      } finally {
        const wasOpen = open;
        stop();
        if (wasOpen) c.close();
      }
    },
    cancel: stop,
  });
  return new Response(body, {
    headers: { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  });
}
