import { mainIdOf, restoreTarget, settleRow, workspaceOf, type Workspace } from './model';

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
  return items.filter((item) => {
    const gone = all.find((w) => w.id === item.workspaceId && w.deletedAt !== null);
    if (gone?.deletedContents === 'trash') return false;
    return workspaceOf({ workspace_id: item.workspaceId }, all) === current;
  });
}

/** Rows that are not in the trash, counted per workspace (what the switcher shows beside each name). */
export function countsOf(rows: Record<string, unknown>[], all: Workspace[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const placed = settleRow(row, all);
    if (placed.trashed_at != null) continue;
    const id = workspaceOf(placed, all);
    if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** The workspace_id a new note or doc is made with; none while Main is not known (the server then uses Main). */
export const placeOfNew = (current: string | null): { workspace_id?: string } =>
  current === null ? {} : { workspace_id: current };

/**
 * What leaving the trash writes: the item comes back to its own workspace, or to Main when that
 * one is gone. `back` is what taking it back (Undo) writes.
 */
export function restorePatch(
  item: Placed,
  all: Workspace[],
): { to: Record<string, unknown>; back: Record<string, unknown> } {
  const target = restoreTarget({ workspace_id: item.workspaceId }, all);
  const own = all.find((w) => w.id === item.workspaceId);
  // a workspace deleted "with its notes" keeps naming the item in Trash; one deleted by moving
  // gets rehomed to Main by the server on any write that names it
  const backId = own?.deletedContents === 'trash' ? item.workspaceId : target;
  return {
    to: { trashed_at: null, ...(target === null ? {} : { workspace_id: target }) },
    back: {
      trashed_at: new Date().toISOString(),
      ...(target === null || typeof backId !== 'string' ? {} : { workspace_id: backId }),
    },
  };
}

/** The workspace an item is in, for a card in Archive or Trash; a workspace deleted "with its notes" is still named. */
export function nameOfPlace(
  item: Placed & { trashedAt?: string | null | undefined },
  all: Workspace[],
): string {
  const own = all.find((w) => w.id === item.workspaceId);
  // a delete that moves leaves what was already in the trash where it was, so it keeps its name
  const stays = own?.deletedContents === 'trash' || item.trashedAt != null;
  if (own && (own.deletedAt === null || stays)) return own.name;
  return all.find((w) => w.isMain)?.name ?? '';
}
