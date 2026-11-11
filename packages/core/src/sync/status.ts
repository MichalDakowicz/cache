import { ApiError } from '../request';
import type { QueuedOp, SyncStatus } from './types';

export const FAILING_ATTEMPTS = 3;

export function computeStatus(
  queue: QueuedOp[],
  conflicts: number,
  offline: boolean,
  lastSyncedAt: string | null,
): SyncStatus {
  const ready = queue.filter((o) => !o.state);
  return {
    offline,
    pending: ready.length,
    failing:
      queue.some((o) => o.state === 'parked-failed') ||
      ready.some((o) => (o.attempts ?? 0) >= FAILING_ATTEMPTS),
    conflicts,
    lastSyncedAt,
  };
}

/** The request never reached the server (supabase-js reports status 0; fetch itself throws TypeError). */
export function isNetworkError(e: unknown): boolean {
  return e instanceof TypeError || (e instanceof ApiError && e.status === 0);
}

/** One exclusive section at a time within this tab. */
export function createMutex(): <T>(fn: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return (fn) => {
    const run = tail.then(fn, fn);
    tail = run.catch(() => undefined);
    return run;
  };
}
