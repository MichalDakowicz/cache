export const OFFER_EVERY_MS = 60 * 60 * 1000;

export interface OfferFacts {
  /** The build this page runs and the build the server has now; unknown when either could not be read. */
  mine: string | undefined;
  latest: string | null;
  /** A note, a doc, a doc not saved yet or a login form is open. */
  itemOpen: boolean;
  /** Another toast is on screen; this one would take its place. */
  toastShowing: boolean;
  /** Edits on this device the server does not have yet. */
  unsynced: number;
  now: number;
  /** When the toast was last shown, or null. */
  offeredAt: number | null;
}

/**
 * Whether to tell the owner that a new version is ready: only when the server's build differs,
 * nothing is open that a reload would interrupt, nothing waits to sync, no other toast is up, and
 * not more than once an hour. While any of that does not hold the answer is no, and it is asked again later.
 */
export function shouldOffer(f: OfferFacts): boolean {
  if (!f.mine || !f.latest || f.latest === f.mine) return false;
  if (f.itemOpen || f.toastShowing || f.unsynced > 0) return false;
  return f.offeredAt === null || f.now - f.offeredAt >= OFFER_EVERY_MS;
}

/** The build id the server reports at this page's own address; null when it cannot be read. */
export async function fetchLatestBuild(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl('/version.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    const version = (body as { version?: unknown } | null)?.version;
    return typeof version === 'string' && version ? version : null;
  } catch {
    return null;
  }
}
