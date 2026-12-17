/** What is left of a toast hiding at `until`: the ms, and the share of its bar. */
export function toastLeft(
  until: number,
  seconds: number,
  now: number,
): { ms: number; share: number } {
  const all = seconds * 1000;
  const ms = Math.min(all, Math.max(0, until - now));
  return { ms, share: ms / all };
}
