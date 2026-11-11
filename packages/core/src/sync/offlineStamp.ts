import type { LocalStore } from './localStore';
import { freshOp } from './pushSettle';

/**
 * The engine only learns it is offline when a request fails, so an edit typed just before that was
 * not stamped. Once a network error shows the outage was already on, every edit still waiting was
 * made during it: stamping them keeps "both changed it while this computer was offline" true.
 */
export async function stampOffline(store: LocalStore): Promise<void> {
  for (const queued of await store.getQueue()) {
    if (queued.state || queued.madeOffline) continue;
    const op = await freshOp(store, queued);
    if (!op.madeOffline) await store.updateOp({ ...op, madeOffline: true });
  }
}
