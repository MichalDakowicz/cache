import { mainIdOf, settleRow, workspaceOf, type Workspace } from '@cache/core';

/** The part of a parsed note or doc that places it. */
export interface Placed {
  workspaceId?: string | null | undefined;
}

export const liveOf = (all: Workspace[]): Workspace[] => all.filter((w) => w.deletedAt === null);

/** The remembered workspace while it is alive, else Main. Null until Main is on this device. */
export function resolveCurrent(stored: string | null, all: Workspace[]): string | null {
  const live = liveOf(all);
  return stored !== null && live.some((w) => w.id === stored) ? stored : mainIdOf(live);
}

/**
 * The items of one workspace. An item without a workspace, or in one that is deleted, is in Main
 * (as the server puts it); one that left with a workspace deleted "with its notes" is in none.
 * With no current workspace yet (Main not pulled) nothing is hidden.
 */
export function inWorkspace<T extends Placed>(
  items: T[],
  current: string | null,
  all: Workspace[],
): T[] {
  if (current === null) return items;
  const live = liveOf(all);
  return items.filter((item) => {
    const gone = all.find((w) => w.id === item.workspaceId && w.deletedAt !== null);
    if (gone?.deletedContents === 'trash') return false;
    return workspaceOf({ workspace_id: item.workspaceId }, live) === current;
  });
}

/** Rows that are not in the trash, counted per workspace (what the switcher shows beside each name). */
export function countsOf(rows: Record<string, unknown>[], all: Workspace[]): Map<string, number> {
  const live = liveOf(all);
  const counts = new Map<string, number>();
  for (const row of rows) {
    const placed = settleRow(row, all);
    if (placed.trashed_at != null) continue;
    const id = workspaceOf(placed, live);
    if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** The workspace_id a new note or doc is made with; none while Main is not known (the server then uses Main). */
export const placeOfNew = (current: string | null): { workspace_id?: string } =>
  current === null ? {} : { workspace_id: current };
