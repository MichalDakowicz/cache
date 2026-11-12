import { guardedGetWith, type Fetched, type GuardedOptions } from './guardedFetch.ts';
import { isBlockedHostname, isBlockedIp, parseHttpUrl } from './ssrf.ts';

/** The guarded page fetch with the real fetch, DNS and address checks. */
export const guardedGet = (start: URL, o: GuardedOptions): Promise<Fetched | null> =>
  guardedGetWith(start, o, {
    fetch: (url, init) => fetch(url, init),
    resolveDns: (host, type) => Deno.resolveDns(host, type),
    isBlockedHostname,
    isBlockedIp,
    parseHttpUrl,
  });
