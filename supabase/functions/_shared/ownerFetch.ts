import { isOwnerBlockedHost, isOwnerBlockedIp, parseOwnerUrl, sameOrigin } from './ownerAddr.ts';
import { ownerFetchWith } from './ownerFetchCore.ts';

/** The owner-trusted fetch with the real fetch and DNS (see ownerFetchCore.ts). */
export const ownerFetch = (url: URL, init: RequestInit): Promise<Response> =>
  ownerFetchWith(url, init, {
    fetch: (u, i) => fetch(u, i),
    resolveDns: (host, type) => Deno.resolveDns(host, type),
    isBlockedHost: isOwnerBlockedHost,
    isBlockedIp: isOwnerBlockedIp,
    parseUrl: parseOwnerUrl,
    sameOrigin,
  });
