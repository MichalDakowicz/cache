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
  const listeners: Array<[AbortSignal, () => void]> = [];
  const detach = () => listeners.forEach(([s, l]) => s.removeEventListener('abort', l));
  for (const s of signals) {
    if (s.aborted) {
      ctl.abort(s.reason);
      detach();
      return ctl.signal;
    }
    const onAbort = () => {
      ctl.abort(s.reason);
      detach();
    };
    s.addEventListener('abort', onAbort, { once: true });
    listeners.push([s, onAbort]);
  }
  return ctl.signal;
}
