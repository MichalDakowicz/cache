// The Supabase edge runtime lets work finish after the response is sent.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

/** Lets `p` finish in the background; its failure is nobody's business. */
export function keepAlive(p: Promise<unknown>): void {
  const settled = p.catch(() => {});
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(settled);
}
