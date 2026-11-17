/**
 * Holds the latest unsaved text of one note: a pause after typing saves it, saves run one at a
 * time in order, and `flush` saves what waits right now (leaving, backgrounding). A failed write
 * is reported once and the text stays pending, so the next change or flush tries it again.
 */
export interface DebouncedSaver {
  set: (body: string) => void;
  flush: () => Promise<void>;
  /** The latest text that is not known to be saved, or null. */
  peek: () => string | null;
  /** True while text waits or a write is running. */
  busy: () => boolean;
  dispose: () => void;
}

export function createDebouncedSaver(
  write: (body: string) => Promise<void>,
  delay: number,
  onError?: (error: unknown) => void,
): DebouncedSaver {
  let pending: string | null = null;
  let running = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve();

  function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (pending === null) return chain;
    const body = pending;
    pending = null;
    running += 1;
    chain = chain.then(async () => {
      try {
        await write(body);
      } catch (error) {
        // a newer edit has superseded this one: it must not come back and overwrite it
        if (pending === null) pending = body;
        onError?.(error);
      } finally {
        running -= 1;
      }
    });
    return chain;
  }

  return {
    set: (body) => {
      pending = body;
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
    flush,
    peek: () => pending,
    busy: () => pending !== null || running > 0,
    dispose: () => clearTimeout(timer),
  };
}
