import type { Refusal } from './shareIntake';

export interface ShareGateDeps {
  /** Whether the card may be seen now: signed in and not locked. Asked, never remembered. */
  seen: () => boolean;
  /** Calls `changed` whenever that answer may have moved. */
  watch: (changed: () => void) => void;
  say: (why: Refusal) => void;
}

/** What waits for the card to be seen; `back` runs each time it is. */
export function createShareGate(d: ShareGateDeps, back: () => void) {
  const waiting = new Set<() => void>();
  d.watch(() => {
    if (!d.seen()) return;
    back();
    waiting.forEach((resume) => resume());
    waiting.clear();
  });
  const opened = () =>
    d.seen() ? Promise.resolve() : new Promise<void>((r) => void waiting.add(r));
  return {
    opened,
    /** A message, once it may be seen, if it is `still` about what is up by then. */
    tell(why: Refusal, still: () => boolean): void {
      if (d.seen()) return d.say(why);
      void opened().then(() => still() && d.say(why));
    },
  };
}
