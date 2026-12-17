import { nameOfPlace } from '../workspaces/view';
import type { Workspace } from '../workspaces/model';
import type { Folder } from './model';
import { folderPath, descendantsOf, pathLabel } from './tree';
import { folderOf, indexById, settleFolderRow, type InFolder } from './settle';

/**
 * The items of one level: the loose ones (`level` null) or the ones directly in a folder. A folder
 * deleted by moving puts its items one level up; one deleted "with its items" hides them.
 */
export function itemsOfLevel<T extends InFolder>(
  items: T[],
  level: string | null,
  folders: Folder[],
): T[] {
  const index = indexById(folders);
  return items.filter((item) => folderOf(item, folders, index) === level);
}

/** Rows that are not in the trash, counted per folder: what the pill beside each name shows. */
export function folderCounts(
  rows: Record<string, unknown>[],
  folders: Folder[],
): Map<string, number> {
  const counts = new Map<string, number>();
  const index = indexById(folders);
  for (const row of rows) {
    const placed = settleFolderRow(row, folders, index);
    if (placed.trashed_at != null || typeof placed.folder_id !== 'string') continue;
    counts.set(placed.folder_id, (counts.get(placed.folder_id) ?? 0) + 1);
  }
  return counts;
}

/** What deleting a folder touches, subfolders and what is in them included. */
export interface DeletePlan {
  /** Notes and docs not in the trash, in the folder or any folder below it. */
  items: number;
  /** Folders below it that are not deleted. */
  folders: number;
  /** An empty folder goes at once, with Undo; one with anything in it asks first. */
  ask: boolean;
}

export function planDelete(
  id: string,
  rows: Record<string, unknown>[],
  folders: Folder[],
): DeletePlan {
  const below = descendantsOf(id, folders);
  const inside = new Set([id, ...below]);
  const counts = folderCounts(rows, folders);
  let items = 0;
  for (const f of inside) items += counts.get(f) ?? 0;
  return { items, folders: below.size, ask: items > 0 || below.size > 0 };
}

/**
 * Where a card in Archive or Trash lived, "School › Maths": the workspace, then the folders down
 * to the item's. An item in the trash still names its folder, deleted or not.
 */
export function placeLabel(
  item: InFolder & { trashedAt?: string | null | undefined },
  workspaces: Workspace[],
  folders: Folder[],
): string {
  const place = nameOfPlace(item, workspaces);
  const level = item.trashedAt != null ? (item.folderId ?? null) : folderOf(item, folders);
  const path = level === null || level === 'gone' ? [] : folderPath(level, folders);
  return path.length === 0 ? place : pathLabel(place, path);
}

/**
 * What the pill beside a folder shows: its live notes and docs and those of every folder below
 * it, so a pill reads the same whether the items are loose in it or one level down.
 */
export function folderTreeCounts(
  rows: Record<string, unknown>[],
  folders: Folder[],
): Map<string, number> {
  const own = folderCounts(rows, folders);
  const below = new Map<string | null, Folder[]>();
  for (const f of folders) {
    if (f.deletedAt !== null) continue;
    below.set(f.parentId, [...(below.get(f.parentId) ?? []), f]);
  }
  const counts = new Map<string, number>();
  // one walk down from each folder with no live folder above it; a loop (never made) is cut
  const total = (f: Folder, walking: Set<string>): number => {
    if (walking.has(f.id)) return 0;
    walking.add(f.id);
    let sum = own.get(f.id) ?? 0;
    for (const child of below.get(f.id) ?? []) sum += total(child, walking);
    counts.set(f.id, sum);
    return sum;
  };
  const live = new Set(folders.filter((f) => f.deletedAt === null).map((f) => f.id));
  for (const f of folders) {
    if (f.deletedAt === null && (f.parentId === null || !live.has(f.parentId))) {
      total(f, new Set());
    }
  }
  return counts;
}
