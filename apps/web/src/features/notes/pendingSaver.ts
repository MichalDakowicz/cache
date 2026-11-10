import { createRetryLoop } from '../docs/retryLoop';

/**
 * Holds the latest unsaved text of one note: a pause after typing saves it, saves run one at a
 * time in order, and a failed save stays pending and is retried on a backoff, or at once on
 * `retryNow`.
 */
export interface PendingSaver {
  set: (body: string) => void;
  flush: () => Promise<void>;
  /** Tries a still-pending save right now (the network or the tab came back). */
  retryNow: () => void;
  /** Forgets the pending text (it went somewhere else). */
  discard: () => void;
}

export function createPendingSaver(
  write: (body: string) => Promise<boolean>,
  delay: number,
): PendingSaver {
  let pending: string | null = null;
  let seq = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve();
  const retry = createRetryLoop(
    () => flush(),
    () => pending !== null,
  );

  function flush(): Promise<void> {
    clearTimeout(timer);
    if (pending === null) return chain;
    const body = pending;
    const mine = seq;
    pending = null;
    chain = chain.then(async () => {
      const ok = await write(body).catch(() => false);
      // a newer edit has superseded this one, so it must not come back and overwrite it
      if (!ok && seq === mine) pending = body;
      if (!ok && pending !== null) retry.failed();
    });
    return chain;
  }

  return {
    set: (body) => {
      pending = body;
      seq += 1;
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
    flush,
    retryNow: retry.now,
    discard: () => {
      clearTimeout(timer);
      pending = null;
      seq += 1;
    },
  };
}
