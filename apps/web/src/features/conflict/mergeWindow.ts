export interface MergeWindow {
  /** True when this call stopped it; false when it had already ended. */
  cancel: () => boolean;
}

export interface MergeWindowEnd {
  /** The time ran out: the shown result is applied. */
  apply: () => void;
  /** The page went away inside the window: nothing is applied and the item goes back as it was. */
  drop: () => void;
}

/** Runs `leave`'s callback when the page goes away; returns what stops listening. */
const onPageLeave = (fn: () => void): (() => void) => {
  addEventListener('pagehide', fn);
  return () => removeEventListener('pagehide', fn);
};

/**
 * The Undo window of "Keep both changes": `apply` runs once when it ends, never when it is
 * cancelled. A page that closes inside it drops it without applying (`drop` puts the item back
 * as it was, so a page restored from the back-forward cache still shows its conflict): the
 * conflict is still parked in the queue and comes back next time.
 */
export function openMergeWindow(
  seconds: number,
  end: MergeWindowEnd,
  leave: (fn: () => void) => () => void = onPageLeave,
): MergeWindow {
  let open = true;
  const finish = (run: 'apply' | 'drop' | null): boolean => {
    if (!open) return false;
    open = false;
    clearTimeout(timer);
    stopLeave();
    if (run) end[run]();
    return true;
  };
  const timer = setTimeout(() => finish('apply'), seconds * 1000);
  const stopLeave = leave(() => finish('drop'));
  return { cancel: () => finish(null) };
}
