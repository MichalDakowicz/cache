/** A server that answers nothing must end as "Can't reach the server.", not as a blank screen. */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * `fetch` that aborts when the response has not begun within `ms`; the caller's own signal still
 * works until the response begins, then it is let go (a long-lived signal must not collect a
 * listener per request).
 */
export function withTimeout(fetchImpl: typeof fetch, ms = REQUEST_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(new Error('request timed out')), ms);
    const own = init?.signal;
    const follow = () => ctl.abort(own?.reason);
    if (own?.aborted) follow();
    else own?.addEventListener('abort', follow, { once: true });
    return fetchImpl(input, { ...init, signal: ctl.signal }).finally(() => {
      clearTimeout(timer);
      own?.removeEventListener('abort', follow);
    });
  };
}

/** The app's fetch for the server: pass it to sign-in, restore and the revoked check. */
export const serverFetch: typeof fetch = (input, init) => withTimeout(fetch)(input, init);

/** A share waits behind an invisible window: with no config soon, the one kept here takes over. */
export const SHARE_CONFIG_TIMEOUT_MS = 3000;

export const shareFetch: typeof fetch = (input, init) => {
  const config = String(input).endsWith('/config.json');
  return withTimeout(fetch, config ? SHARE_CONFIG_TIMEOUT_MS : REQUEST_TIMEOUT_MS)(input, init);
};
