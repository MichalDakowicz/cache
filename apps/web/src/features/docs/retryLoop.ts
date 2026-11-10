const DELAYS = [2000, 5000, 10000, 30000];

/** Quiet backoff between retries: 2 s, 5 s, 10 s, then every 30 s. */
export function retryDelay(failures: number): number {
  return DELAYS[Math.min(failures, DELAYS.length - 1)]!;
}

/**
 * Retries a failed save until nothing is pending: on a backoff timer, or at once when `now`
 * is called (the network came back, the tab became visible). `run` must flush the latest
 * pending text, so a retry can never bring older text back over newer.
 */
export function createRetryLoop(run: () => Promise<void>, pending: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  const schedule = () => {
    if (timer !== undefined) return;
    timer = setTimeout(() => void attempt(), retryDelay(failures));
    failures += 1;
  };

  const attempt = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (!pending()) {
      failures = 0;
      return;
    }
    await run();
    if (pending()) schedule();
    else failures = 0;
  };

  return {
    /** A save just failed: make sure a retry is coming. */
    failed: schedule,
    /** A save went through: the next failure starts the backoff over. */
    reset: () => {
      failures = 0;
    },
    /** Nothing is waiting any more: drop the timer. */
    stop: () => {
      clearTimeout(timer);
      timer = undefined;
      failures = 0;
    },
    /** Try again immediately if something is still waiting. */
    now: () => {
      if (pending()) void attempt();
    },
  };
}
