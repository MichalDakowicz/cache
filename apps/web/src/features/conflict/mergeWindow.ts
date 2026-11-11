export interface MergeWindow {
  /** True when this call stopped it; false when it had already ended. */
  cancel: () => boolean;
}

/** Runs `leave`'s callback when the page goes away; returns what stops listening. */
const onPageLeave = (fn: () => void): (() => void) => {
  addEventListener('pagehide', fn);
  return () => removeEventListener('pagehide', fn);
};

/**
 * The Undo window of "Keep both changes": `apply` runs once when it ends, never when it is
 * cancelled. A page that closes inside it drops it without applying: the conflict is still parked
 * in the queue and comes back next time.
 */
export function openMergeWindow(
  seconds: number,
  apply: () => void,
  leave: (fn: () => void) => () => void = onPageLeave,
): MergeWindow {
  let open = true;
  const end = (run: boolean): boolean => {
    if (!open) return false;
    open = false;
    clearTimeout(timer);
    stopLeave();
    if (run) apply();
    return true;
  };
  const timer = setTimeout(() => end(true), seconds * 1000);
  const stopLeave = leave(() => end(false));
  return { cancel: () => end(false) };
}
