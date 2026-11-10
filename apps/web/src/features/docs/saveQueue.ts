import { createRetryLoop } from './retryLoop';

/**
 * The text waiting to be saved. Saves never overlap, and a failed save keeps its text waiting
 * (unless newer text arrived) and retries on a backoff, or at once on `retryNow`. `onError`
 * fires once per failure streak, not on every retry.
 */
export function createSaveQueue(
  save: (body: string) => Promise<void>,
  onError: () => void,
) {
  let pending: string | null = null;
  let chain: Promise<void> = Promise.resolve();
  let failing = false;
  const retry = createRetryLoop(
    () => flush(),
    () => pending !== null,
  );

  function flush(): Promise<void> {
    const body = pending;
    if (body === null) return chain;
    pending = null;
    chain = chain.then(async () => {
      try {
        await save(body);
        failing = false;
      } catch {
        pending ??= body;
        if (!failing) onError();
        failing = true;
        retry.failed();
      }
    });
    return chain;
  }

  return {
    set(body: string) {
      pending = body;
    },
    hasPending: () => pending !== null,
    flush,
    retryNow: retry.now,
  };
}
