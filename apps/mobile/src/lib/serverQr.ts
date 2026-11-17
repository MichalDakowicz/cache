import { normaliseServerAddress } from '@cache/core';

const WEB_ADDRESS = /^https?:\/\//i;

/**
 * The server address a scanned code holds: only an http(s) address counts, read the way a typed one
 * is. Anything else (a wifi code, a text, another app's link) is nothing, and the scan goes on.
 */
export function addressFromQr(data: string): string | null {
  const text = data.trim();
  return WEB_ADDRESS.test(text) ? normaliseServerAddress(text) : null;
}
