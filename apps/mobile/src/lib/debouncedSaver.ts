/**
 * Holds the latest unsaved text of one note: a pause after typing saves it, saves run one at a
 * time in order, and `flush` saves what waits right now (leaving, backgrounding). A failed write
 * is reported once and the text stays pending, so the next change or flush tries it again. Text
 * equal to the last saved text (`saved` is what the note held when it opened) is never written.
 */
export interface DebouncedSaver {
  set: (body: string) => void;
  flush: () => Promise<void>;
  /** The latest text that is not known to be saved, or null. */
  peek: () => string | null;
  /** True while text waits or a write is running. */
  busy: () => boolean;
  /** The note now holds this text (it came in from elsewhere): writing it again would be a no-op. */
  known: (body: string) => void;
  dispose: () => void;
}

export function createDebouncedSaver(
  write: (body: string) => Promise<void>,
  delay: number,
  onError?: (error: unknown) => void,
  saved?: string,
  onIdle?: () => void,
): DebouncedSaver {
  let pending: string | null = null;
  // counts `set` calls, so a failed write knows whether newer text came in after it
  let revision = 0;
  let lastSaved = saved;
  let running = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve();

  function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (pending === null) return chain;
    const body = pending;
    const at = revision;
    pending = null;
    if (running === 0 && body === lastSaved) return chain;
    running += 1;
    chain = chain.then(async () => {
      try {
        // judged only once earlier writes finished: a revert to the saved text while a newer one
        // was being written must still be written
        if (body === lastSaved) return;
        await write(body);
        lastSaved = body;
      } catch (error) {
        // a newer edit (waiting, or already written) supersedes this one: it must not come back
        if (at === revision) pending = body;
        onError?.(error);
      } finally {
        running -= 1;
        if (running === 0 && pending === null) onIdle?.();
      }
    });
    return chain;
  }

  return {
    set: (body) => {
      revision += 1;
      pending = body;
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
    flush,
    peek: () => pending,
    busy: () => pending !== null || running > 0,
    known: (body) => {
      lastSaved = body;
    },
    dispose: () => clearTimeout(timer),
  };
}
