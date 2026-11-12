export const WARM_INTERVAL_MS = 60_000;

/** Fire-and-forget: at most one call per interval, nothing when not ready, errors ignored. */
export function createWarmer(
  call: () => Promise<unknown>,
  ready: () => boolean,
  now: () => number = Date.now,
  intervalMs: number = WARM_INTERVAL_MS,
): () => void {
  let last = -Infinity;
  return () => {
    if (!ready()) return;
    const t = now();
    if (t - last < intervalMs) return;
    last = t;
    void call().catch(() => undefined);
  };
}
