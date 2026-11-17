const flushes = new Set<() => Promise<void>>();

/** An editor registers how to save what is typed; the app calls them all before it goes away. */
export function onFlush(fn: () => Promise<void>): () => void {
  flushes.add(fn);
  return () => {
    flushes.delete(fn);
  };
}

export const flushAll = (): Promise<void> =>
  Promise.allSettled([...flushes].map((fn) => fn())).then(() => undefined);
