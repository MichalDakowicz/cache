import { ApiError } from '../request';
import type { QueuedOp, SyncStatus } from './types';

export const FAILING_ATTEMPTS = 3;

export const INITIAL_STATUS: SyncStatus = {
  offline: false,
  pending: 0,
  failing: false,
  refused: 0,
  conflicts: 0,
  lastSyncedAt: null,
  pulledOnce: false,
};

export function computeStatus(
  queue: QueuedOp[],
  conflicts: number,
  offline: boolean,
  lastSyncedAt: string | null,
  pulledOnce: boolean,
): SyncStatus {
  const ready = queue.filter((o) => !o.state);
  const refused = queue.filter((o) => o.state === 'parked-failed').length;
  return {
    offline,
    pending: ready.length,
    failing: refused > 0 || ready.some((o) => (o.attempts ?? 0) >= FAILING_ATTEMPTS),
    refused,
    conflicts,
    lastSyncedAt,
    pulledOnce,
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
