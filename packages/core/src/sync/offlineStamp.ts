import type { LocalStore } from './localStore';

/**
 * The engine only learns it is offline when a request fails, so an edit typed just before that was
 * not stamped. Once a network error shows the outage was already on, every edit still waiting was
 * made during it: stamping them keeps "both changed it while this computer was offline" true. One
 * store step, so typing folded into an op meanwhile is never overwritten with an older copy of it.
 */
export async function stampOffline(store: LocalStore): Promise<void> {
  await store.mutateQueue((queue) => ({
    put: queue.filter((q) => !q.state && !q.madeOffline).map((q) => ({ ...q, madeOffline: true })),
  }));
}
