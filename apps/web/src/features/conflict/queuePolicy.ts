import type { SyncConflict, SyncTable } from '@cache/core';

export interface Held {
  /** Closed with Escape or the scrim: still pending, shown again when the item is opened. */
  dismissed: ReadonlySet<string>;
  /** "Keep both changes" is inside its Undo window. */
  merging: ReadonlySet<string>;
}

export interface OpenItem {
  table: SyncTable;
  id: string;
}

export const conflictKey = (c: OpenItem): string => `${c.table}:${c.id}`;

/**
 * The one conflict to show. The one already showing stays; otherwise the one of the open note or
 * doc, otherwise the first. Dismissed ones and ones being merged wait.
 */
export function pickConflict(
  conflicts: SyncConflict[],
  held: Held,
  open: OpenItem | null,
  current: string | null,
): SyncConflict | null {
  const live = conflicts.filter((c) => {
    const key = conflictKey(c);
    return !held.dismissed.has(key) && !held.merging.has(key);
  });
  const keep = current === null ? undefined : live.find((c) => conflictKey(c) === current);
  const here = open && live.find((c) => conflictKey(c) === conflictKey(open));
  return keep ?? here ?? live[0] ?? null;
}

/** Opening an item brings its dismissed conflict back. */
export function reopenFor(
  dismissed: ReadonlySet<string>,
  open: OpenItem | null,
): ReadonlySet<string> {
  if (!open || !dismissed.has(conflictKey(open))) return dismissed;
  const next = new Set(dismissed);
  next.delete(conflictKey(open));
  return next;
}
