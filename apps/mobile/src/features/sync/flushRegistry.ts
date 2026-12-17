import { isPicking } from '../images/pickState';

/** `picking`: the gallery or camera is open, so the app left the screen but the owner is still at it. */
type Flush = (picking: boolean) => Promise<void>;

const flushes = new Set<Flush>();

/** An editor registers how to save what is typed; the app calls them all before it goes away. */
export function onFlush(fn: Flush): () => void {
  flushes.add(fn);
  return () => {
    flushes.delete(fn);
  };
}

export const flushAll = (): Promise<void> =>
  Promise.allSettled([...flushes].map((fn) => fn(isPicking()))).then(() => undefined);
