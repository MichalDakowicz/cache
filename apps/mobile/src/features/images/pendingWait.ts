const TRIES = 12;
const GAP_MS = 500;

interface KeptPick<D> {
  /** The destination still kept, so a pick was open. */
  read: () => D | null;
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
export function createPickRecovery<T, D>(
  ask: () => Promise<T[]>,
  pick: KeptPick<D>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): () => Promise<{ got: T[]; to: D | null }> {
  let running = false;
  return async () => {
    if (running) return { got: [], to: null };
    running = true;
    try {
      // read now: a pick opened while this waits keeps its own destination
      const to = pick.read();
      const was = JSON.stringify(to);
      const done = () => {
        if (!pick.picking() && JSON.stringify(pick.read()) === was) pick.forget();
      };
      for (let i = 1; ; i++) {
        const got = await ask();
        if (got.length) {
          done();
          return { got, to };
        }
        if (pick.picking()) return { got, to };
        if (i >= TRIES || !pick.read()) {
          done();
          return { got, to };
        }
        await sleep(GAP_MS);
      }
    } finally {
      running = false;
    }
  };
}
