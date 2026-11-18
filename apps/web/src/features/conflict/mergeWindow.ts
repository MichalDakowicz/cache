import { openMergeWindow as open, type MergeWindow, type MergeWindowEnd } from '@cache/core';

export type { MergeWindow, MergeWindowEnd };

/** Runs `leave`'s callback when the page goes away; returns what stops listening. */
const onPageLeave = (fn: () => void): (() => void) => {
  addEventListener('pagehide', fn);
  return () => removeEventListener('pagehide', fn);
};

/** The Undo window of "Keep both changes"; a page that closes inside it drops it without applying. */
export const openMergeWindow = (
  seconds: number,
  end: MergeWindowEnd,
  leave: (fn: () => void) => () => void = onPageLeave,
): MergeWindow => open(seconds, end, leave);
