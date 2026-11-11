const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/** Lower-case host of a URL typed with or without a scheme; '' when there is none. */
export function hostOf(url: string): string {
  const raw = url.trim();
  if (!raw) return '';
  try {
    return new URL(SCHEME.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** A leading `www.` is dropped when at least one more dot follows it: `www.com` stays. */
export const stripWww = (host: string): string => host.replace(/^www\.(?=[^.]+\.)/i, '');

/** The host as a name for a login, without a leading `www.`. */
export function siteHost(url: string): string {
  return stripWww(hostOf(url));
}
