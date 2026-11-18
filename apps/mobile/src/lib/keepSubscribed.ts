type Trigger = (fire: () => void) => () => void;
type Stop = () => void | Promise<void>;

/**
 * A live subscription that is made again whenever a trigger fires (the app back in front, the
 * network back): a socket the phone put to sleep may never say it is gone. A subscribe that throws
 * leaves nothing running until the next trigger. A stop that returns a promise is waited for
 * before the next subscribe, since a channel still leaving would be handed back and not run.
 * Returns what stops it all.
 */
export function keepSubscribed(subscribe: () => Stop, triggers: Trigger[]): () => void {
  let stop: Stop | undefined;
  let live = true;
  /** The latest removal still under way: the next subscribe waits for it. */
  let leaving: Promise<void> | null = null;
  let generation = 0;
  const start = () => {
    try {
      stop = subscribe();
    } catch {
      stop = undefined;
    }
  };
  const release = () => {
    const old = stop;
    stop = undefined;
    let gone: void | Promise<void>;
    try {
      gone = old?.();
    } catch {
      return;
    }
    if (!gone) return;
    const done: Promise<void> = gone.then(
      () => undefined,
      () => undefined,
    );
    leaving = done;
    void done.then(() => {
      if (leaving === done) leaving = null;
    });
  };
  const restart = () => {
    if (!live) return;
    const mine = ++generation;
    release();
    const go = () => {
      if (!live || mine !== generation) return;
      if (leaving) void leaving.then(go);
      else start();
    };
    go();
  };
  start();
  const off = triggers.map((t) => t(restart));
  return () => {
    live = false;
    off.forEach((fn) => fn());
    release();
  };
}
