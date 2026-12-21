const TRIES = 12;
const GAP_MS = 500;

interface KeptPick {
  /** Whether a destination is still kept, so a pick was open. */
  kept: () => boolean;
  /** Whether the gallery or camera is open right now, in this process. */
  picking: () => boolean;
  forget: () => void;
}

/**
 * The picker's native side stores a result that outlived a killed app only while the app starts,
 * which may be after the first ask, so ask again while a destination is kept. When nothing comes
 * (cancelled), forget it: it must not catch a later picture.
 *
 * One recovery runs at a time: a second one could give up and forget the destination while the
 * first is still reading the photo.
 */
export function createPickRecovery<T>(
  ask: () => Promise<T[]>,
  pick: KeptPick,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): () => Promise<T[]> {
  let running = false;
  return async () => {
    if (running) return [];
    running = true;
    try {
      for (let i = 1; ; i++) {
        const got = await ask();
        if (got.length) return got;
        if (pick.picking()) return [];
        if (i >= TRIES || !pick.kept()) {
          pick.forget();
          return [];
        }
        await sleep(GAP_MS);
      }
    } finally {
      running = false;
    }
  };
}
