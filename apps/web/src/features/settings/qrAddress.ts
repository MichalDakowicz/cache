const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * The address the code carries: the server this device is connected to, the way sign-in reads it
 * (origin plus a sub-path, no trailing slash). Going through URL gives the host in punycode and
 * drops the query, fragment and credentials, so the code holds only what reaches the server.
 * Empty when the address is not an http or https one.
 */
export function qrAddress(server: string): string {
  const typed = server.trim();
  if (!typed) return '';
  try {
    const url = new URL(SCHEME.test(typed) ? typed : `https://${typed}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}
