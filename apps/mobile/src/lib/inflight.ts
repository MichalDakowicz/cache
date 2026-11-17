/**
 * Counts the calls that are on their way, so a wipe can wait for them, and refuses new ones once
 * the copy is being forgotten.
 */
export interface Inflight {
  /** Runs `work` counted; after `refuse` it is not started at all. */
  track: <T>(work: () => Promise<T>) => Promise<T>;
  refuse: () => void;
  /** Resolves when nothing is running (checked again a moment later), or after `maxMs`. */
  idle: (maxMs: number) => Promise<void>;
}

export function createInflight(): Inflight {
  let active = 0;
  let refused = false;
  const waiting = new Set<() => void>();
  const settle = () => {
    if (active === 0) for (const w of [...waiting]) w();
  };
  return {
    async track(work) {
      if (refused) throw new Error('Forgotten');
      active += 1;
      try {
        return await work();
      } finally {
        active -= 1;
        settle();
      }
    },
    refuse: () => {
      refused = true;
    },
    idle: (maxMs) =>
      new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(cap);
          waiting.delete(check);
          resolve();
        };
        // the cycle that just returned still has its own write to make: look once more
        const check = () => {
          if (active > 0) return;
          waiting.delete(check);
          setTimeout(() => (active === 0 ? finish() : waiting.add(check)), 0);
        };
        const cap = setTimeout(finish, maxMs);
        if (active === 0) check();
        else waiting.add(check);
      }),
  };
}
