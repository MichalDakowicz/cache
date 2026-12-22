import type { RowRef, SyncStatus } from '../sync/types';
import { REFUSED_COPY } from './refused';

export interface SyncDotState {
  /** `faint` is offline, `warn` is something that needs a look. */
  tone: 'faint' | 'warn';
  label: string;
}

export const plural = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;

/**
 * What the dock's dot shows, or null for nothing. Edits merely in flight while online are normal
 * and show nothing. When several things apply: a conflict, then a refused edit, then offline,
 * then failing (an offline device is not "retrying" because of what the server said earlier).
 */
export function syncDot(status: SyncStatus, waiting: number): SyncDotState | null {
  if (status.conflicts > 0) return { tone: 'warn', label: 'Edited in two places' };
  if (status.refused > 0) return { tone: 'warn', label: REFUSED_COPY };
  if (status.offline) {
    return {
      tone: 'faint',
      label: waiting > 0 ? `Offline · ${plural(waiting, 'edit')} waiting` : 'Offline',
    };
  }
  if (status.failing) return { tone: 'warn', label: "Couldn't sync · retrying" };
  return null;
}

/**
 * What a click on the dot opens: the first item in conflict, which opens straight into its split,
 * else the first refused item (the dot is about the same one, see above); Settings otherwise.
 */
export function dotTarget(
  status: SyncStatus,
  refused: readonly RowRef[],
  conflicted: readonly RowRef[],
): RowRef | 'settings' {
  if (status.conflicts > 0) return conflicted[0] ?? 'settings';
  return (status.refused > 0 && refused[0]) || 'settings';
}
