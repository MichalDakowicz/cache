type Trigger = (fire: () => void) => () => void;

/**
 * A live subscription that is made again whenever a trigger fires (the app back in front, the
 * network back): a socket the phone put to sleep may never say it is gone. A subscribe that throws
 * leaves nothing running until the next trigger. Returns what stops it all.
 */
export function keepSubscribed(subscribe: () => () => void, triggers: Trigger[]): () => void {
  let stop: (() => void) | undefined;
  let live = true;
  const start = () => {
    try {
      stop = subscribe();
    } catch {
      stop = undefined;
    }
  };
  const restart = () => {
    if (!live) return;
    stop?.();
    start();
  };
  start();
  const off = triggers.map((t) => t(restart));
  return () => {
    live = false;
    off.forEach((fn) => fn());
    stop?.();
  };
}
