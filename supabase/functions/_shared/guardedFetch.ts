// The guarded page fetch. Everything it needs from the outside is passed in (`GuardDeps`), so no
// imports and vitest can load this file as it is; `guarded.ts` supplies the real ones.

const MAX_REDIRECTS = 3;

export type GuardDeps = {
  fetch: (url: URL, init: RequestInit) => Promise<Response>;
  resolveDns: (host: string, type: 'A' | 'AAAA') => Promise<string[]>;
  isBlockedHostname: (host: string) => boolean;
  isBlockedIp: (ip: string) => boolean;
  parseHttpUrl: (raw: unknown) => URL | null;
};

export type Fetched = { type: string; bytes: Uint8Array };
export type GuardedOptions = {
  ms: number;
  maxBytes: number;
  userAgent: string;
  accept: string;
  /** Only a body of a wanted content type is read; for any other the bytes are empty. */
  wants: (contentType: string) => boolean;
  signal?: AbortSignal;
};

function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error('deadline'));
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/** Public addresses for the host, or null when the host is refused or does not resolve. */
async function resolvePublic(host: string, signal: AbortSignal, d: GuardDeps): Promise<string[] | null> {
  if (d.isBlockedHostname(host)) return null;
  if (host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host)) {
    return d.isBlockedIp(host) ? null : [host.replace(/^\[|\]$/g, '')];
  }
  const ips: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try {
      ips.push(...(await withDeadline(d.resolveDns(host, type), signal)));
    } catch {
      if (signal.aborted) return null;
    }
  }
  return ips.length > 0 && !ips.some(d.isBlockedIp) ? ips : null;
}

async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  const all = new Uint8Array(Math.min(size, max));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, all.length - at);
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/**
 * GETs a page from the public internet only: http/https on ports 80/443, no credentials, the name
 * resolved and every address vetted, redirects followed by hand (at most 3, each one vetted) and the
 * answer discarded if the host now points somewhere private. Null for anything refused or failed.
 */
export async function guardedGetWith(
  start: URL,
  o: GuardedOptions,
  d: GuardDeps,
): Promise<Fetched | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.ms);
  const stop = () => ctl.abort();
  o.signal?.addEventListener('abort', stop, { once: true });
  try {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!(await resolvePublic(url.hostname, ctl.signal, d))) return null;

      // DNS rebinding: fetch resolves the name again on its own and cannot be pinned to the vetted
      // address (https needs the certificate checked for the host name, and the edge runtime ignores a
      // custom Host header for http). So the answer is re-checked after the response (below) and,
      // properly, the container's egress should be restricted. A request may still reach a private
      // address; only its result is discarded.
      const res = await d.fetch(url, {
        redirect: 'manual',
        signal: ctl.signal,
        headers: { 'User-Agent': o.userAgent, Accept: o.accept },
      });

      const loc = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && loc) {
        await res.body?.cancel().catch(() => {});
        let next: URL | null = null;
        try {
          next = d.parseHttpUrl(new URL(loc, url).href);
        } catch {
          next = null;
        }
        if (!next) return null;
        url = next;
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      const type = res.headers.get('content-type') ?? '';
      let bytes: Uint8Array = new Uint8Array();
      if (o.wants(type)) bytes = await readCapped(res, o.maxBytes);
      else await res.body?.cancel().catch(() => {});
      if (!(await resolvePublic(url.hostname, ctl.signal, d))) return null;
      return { type, bytes };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    o.signal?.removeEventListener('abort', stop);
  }
}
