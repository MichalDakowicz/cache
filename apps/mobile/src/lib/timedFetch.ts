import { anySignal } from '@cache/core';

/** A server that answers nothing must end as "Can't reach the server.", not as a blank screen. */
export const REQUEST_TIMEOUT_MS = 15_000;

/** `fetch` that aborts when the response has not begun within `ms`; the caller's own signal still works. */
export function withTimeout(fetchImpl: typeof fetch, ms = REQUEST_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(new Error('request timed out')), ms);
    const signal = init?.signal ? anySignal([init.signal, timeout.signal]) : timeout.signal;
    return fetchImpl(input, { ...init, signal }).finally(() => clearTimeout(timer));
  };
}

/** The app's fetch for the server: pass it to sign-in, restore and the revoked check. */
export const serverFetch: typeof fetch = (input, init) => withTimeout(fetch)(input, init);
