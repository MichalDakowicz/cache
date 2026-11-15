/** `DOMException` is missing on Hermes; an Error named AbortError is what every caller tests for. */
export function abortError(): Error {
  if (typeof DOMException !== 'undefined') return new DOMException('Aborted', 'AbortError');
  const e = new Error('Aborted');
  e.name = 'AbortError';
  return e;
}

export const isAbortError = (e: unknown): boolean =>
  (e as { name?: unknown } | null)?.name === 'AbortError';

/** `AbortSignal.any` where it exists, else a signal that follows every one of them. */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  if (typeof AbortSignal.any === 'function') return AbortSignal.any(signals);
  const ctl = new AbortController();
  for (const s of signals) {
    if (s.aborted) {
      ctl.abort(s.reason);
      break;
    }
    s.addEventListener('abort', () => ctl.abort(s.reason), { once: true });
  }
  return ctl.signal;
}
