// A fetch for the owner's own servers (MCP). Everything it needs from outside is passed in
// (`OwnerFetchDeps`), so this file imports nothing and vitest can load it as it is;
// `ownerFetch.ts` supplies the real ones. Not the SSRF guard of guardedFetch.ts: the LAN is allowed.

export const OWNER_MAX_BODY = 1_000_000;
const MAX_REDIRECTS = 3;

export type OwnerFetchDeps = {
  fetch: (url: URL, init: RequestInit) => Promise<Response>;
  resolveDns: (host: string, type: 'A' | 'AAAA') => Promise<string[]>;
  isBlockedHost: (host: string) => boolean;
  isBlockedIp: (ip: string) => boolean;
  parseUrl: (raw: unknown) => URL | null;
  sameOrigin: (a: URL, b: URL) => boolean;
};

/** `blocked`: the address is not one the owner's servers may be at; `unreachable`: no answer. */
export class OwnerFetchError extends Error {
  constructor(readonly code: 'blocked' | 'unreachable') {
    super(code);
  }
}

function withDeadline<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return work;
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error('deadline'));
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

const isLiteral = (host: string) => host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host);

/** Throws when the host is refused or has no address; a name that points anywhere refused is refused. */
async function vet(host: string, signal: AbortSignal | undefined, d: OwnerFetchDeps): Promise<void> {
  if (d.isBlockedHost(host)) throw new OwnerFetchError('blocked');
  if (isLiteral(host)) return;
  const ips: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try {
      ips.push(...(await withDeadline(d.resolveDns(host, type), signal)));
    } catch {
      if (signal?.aborted) throw new OwnerFetchError('unreachable');
    }
  }
  if (ips.some(d.isBlockedIp)) throw new OwnerFetchError('blocked');
  if (ips.length === 0) throw new OwnerFetchError('unreachable');
}

/** The request as a GET with no body, the way a browser follows a 301, 302 or 303. */
function withoutBody(init: RequestInit): RequestInit {
  const headers = new Headers(init.headers);
  headers.delete('content-type');
  headers.delete('content-length');
  const { body: _body, ...rest } = init;
  return { ...rest, method: 'GET', headers };
}

/** The body, ended after `max` bytes. */
function capped(body: ReadableStream<Uint8Array>, max: number): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let seen = 0;
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      const { done, value } = await reader.read();
      if (done) return c.close();
      seen += value.length;
      if (seen > max) {
        c.enqueue(value.subarray(0, value.length - (seen - max)));
        c.close();
        await reader.cancel().catch(() => {});
        return;
      }
      c.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

/**
 * Fetches `start` for the owner: http/https at any port, the name resolved and every address vetted,
 * redirects followed by hand (at most 3, same scheme, host and port only) and the body cut at 1 MB.
 * A 307/308 repeats the request with its body; a 301/302/303 goes on as a GET without one.
 * Throws an OwnerFetchError.
 */
export async function ownerFetchWith(
  start: URL,
  init: RequestInit,
  d: OwnerFetchDeps,
  maxBytes = OWNER_MAX_BODY,
): Promise<Response> {
  const signal = init.signal ?? undefined;
  if (!d.parseUrl(start.href)) throw new OwnerFetchError('blocked');
  let url = start;
  let sent = init;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await vet(url.hostname, signal, d);
    let res: Response;
    try {
      res = await d.fetch(url, { ...sent, redirect: 'manual' });
    } catch {
      throw new OwnerFetchError('unreachable');
    }
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      await res.body?.cancel().catch(() => {});
      let next: URL | null = null;
      try {
        next = d.parseUrl(new URL(loc, url).href);
      } catch {
        next = null;
      }
      if (!next || !d.sameOrigin(url, next)) throw new OwnerFetchError('blocked');
      if ([301, 302, 303].includes(res.status) && sent.method !== 'HEAD') sent = withoutBody(sent);
      url = next;
      continue;
    }
    // The name may have been pointed somewhere refused since it was vetted (fetch resolves it again
    // on its own and cannot be pinned): the answer is then thrown away. A residual remains: DNS
    // rebinding between the first check and the request still sends that request (the edge runtime
    // offers no way to pin the address), only the answer is kept from the caller.
    try {
      await vet(url.hostname, signal, d);
    } catch (e) {
      await res.body?.cancel().catch(() => {});
      throw e;
    }
    if (!res.body) return res;
    return new Response(capped(res.body, maxBytes), { status: res.status, headers: res.headers });
  }
  throw new OwnerFetchError('blocked');
}
