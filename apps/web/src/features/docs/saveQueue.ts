/**
 * The text waiting to be saved. Saves never overlap, and a failed save keeps its text waiting
 * (unless newer text arrived) so the next trigger or the close tries again.
 */
export function createSaveQueue(
  save: (body: string) => Promise<void>,
  onError: () => void,
) {
  let pending: string | null = null;
  let chain: Promise<void> = Promise.resolve();
  return {
    set(body: string) {
      pending = body;
    },
    hasPending: () => pending !== null,
    flush(): Promise<void> {
      const body = pending;
      if (body === null) return chain;
      pending = null;
      chain = chain.then(async () => {
        try {
          await save(body);
        } catch {
          pending ??= body;
          onError();
        }
      });
      return chain;
    },
  };
}
