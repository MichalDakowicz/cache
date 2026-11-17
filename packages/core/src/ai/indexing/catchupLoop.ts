export interface CatchupStep {
  embedded: number;
  remaining: number;
}

/**
 * Asks for batches until nothing remains. Stops quietly on any failure (Ollama down, offline) and
 * as soon as a batch makes no progress (nothing embedded and nothing fewer waiting), so a row that
 * cannot be embedded never makes this spin.
 */
export async function runCatchup(
  step: () => Promise<CatchupStep>,
  keepGoing: () => boolean,
): Promise<void> {
  let waiting = Infinity;
  while (keepGoing()) {
    let done: CatchupStep;
    try {
      done = await step();
    } catch {
      return;
    }
    if (done.remaining <= 0) return;
    if (done.embedded <= 0 && done.remaining >= waiting) return;
    waiting = done.remaining;
  }
}

export const INDEX_LOCK = 'cache-ai-index';

export interface LockQueryLike {
  query?: () => Promise<{ held?: { name?: string }[] }>;
}

export interface LockManagerLike {
  request(
    name: string,
    options: { ifAvailable: true },
    callback: (lock: unknown) => Promise<void> | void,
  ): Promise<unknown>;
}

/** One loop per browser: another tab already running it makes this a no-op. */
export async function withIndexLock(
  run: () => Promise<void>,
  locks: LockManagerLike | undefined,
): Promise<void> {
  if (!locks) return run();
  await locks.request(INDEX_LOCK, { ifAvailable: true }, (lock) => (lock ? run() : undefined));
}

/** Whether any tab of this browser holds the index lock; false when the browser cannot tell. */
export async function indexLockHeld(locks: LockQueryLike | undefined): Promise<boolean> {
  if (typeof locks?.query !== 'function') return false;
  try {
    const { held } = await locks.query();
    return (held ?? []).some((l) => l.name === INDEX_LOCK);
  } catch {
    return false;
  }
}
