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
