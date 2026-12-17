import { workspaceOf, type Workspace } from '../workspaces/model';
import type { Folder } from './model';

type Row = Record<string, unknown>;
/** The part of a parsed note or doc that places it. */
export interface InFolder {
  workspaceId?: string | null | undefined;
  folderId?: string | null | undefined;
}

/** The folders by id, for code that settles many rows against one list. */
export const indexById = (folders: Folder[]): Map<string, Folder> =>
  new Map(folders.map((f) => [f.id, f]));

type Landing = { at: string | null; trashedAt?: undefined } | { at: null; trashedAt: string };

/**
 * Where a folder delete that is queued, or just landed, leaves what is in the folder: a 'move'
 * walks up to the nearest folder that is not deleted (null: the workspace top), a 'trash' sends
 * the item to the trash. A folder this device does not know stays as it is, like a workspace.
 */
export function landing(
  folderId: string,
  folders: Folder[],
  index: Map<string, Folder> = indexById(folders),
): Landing {
  let at: string | null = folderId;
  for (let i = 0; i <= folders.length && at !== null; i++) {
    const f = index.get(at);
    if (!f || f.deletedAt === null) return { at };
    if (f.deletedContents === 'trash') return { at: null, trashedAt: f.deletedAt };
    at = f.parentId;
  }
  return { at: null };
}

/**
 * The row as the server will hold it once a folder delete that is queued, or just landed, has run.
 * What already sits in the trash stays where it is and keeps naming its folder.
 */
export function settleFolderRow<T extends Row>(
  row: T,
  folders: Folder[],
  index: Map<string, Folder> = indexById(folders),
): T {
  if (typeof row.folder_id !== 'string' || row.trashed_at != null) return row;
  const there = landing(row.folder_id, folders, index);
  if (there.trashedAt !== undefined) return { ...row, trashed_at: there.trashedAt };
  return there.at === row.folder_id ? row : { ...row, folder_id: there.at };
}

/**
 * The folder a live item is shown in, null at the workspace top, 'gone' for one a 'trash' delete
 * took with its folder.
 */
export function folderOf(
  item: InFolder,
  folders: Folder[],
  index: Map<string, Folder> = indexById(folders),
): string | null | 'gone' {
  if (typeof item.folderId !== 'string') return null;
  const there = landing(item.folderId, folders, index);
  return there.trashedAt !== undefined ? 'gone' : there.at;
}

/** The folder, or the nearest one above it that is not deleted; null is the workspace top. */
export function nearestLive(folderId: string | null, folders: Folder[]): string | null {
  for (let i = 0; i <= folders.length && folderId !== null; i++) {
    const f = folders.find((x) => x.id === folderId);
    if (!f || f.deletedAt === null) return folderId;
    folderId = f.parentId;
  }
  return null;
}

/**
 * Where an item that leaves the trash lands, as the server puts it: its folder, else the nearest
 * folder above it that is not deleted, in whichever workspace that folder is now (one deleted by
 * moving took its folders to Main); none left: the top of its own workspace, Main when that one is
 * deleted.
 */
export function restoredPlace(
  item: InFolder,
  workspaces: Workspace[],
  folders: Folder[],
): { workspaceId: string | null; folderId: string | null } {
  const workspaceId = workspaceOf({ workspace_id: item.workspaceId }, workspaces);
  if (typeof item.folderId !== 'string') return { workspaceId, folderId: null };
  const at = nearestLive(item.folderId, folders);
  const kept = folders.find((f) => f.id === at);
  return kept
    ? { workspaceId: kept.workspaceId, folderId: kept.id }
    : { workspaceId, folderId: null };
}

/** What leaving the trash writes beyond `trashed_at`: the folder only when it differs from the item's. */
export function restoreFolderPatch(
  item: InFolder,
  workspaces: Workspace[],
  folders: Folder[],
): { folder_id: string | null } | Record<string, never> {
  if (typeof item.folderId !== 'string') return {};
  const { folderId } = restoredPlace(item, workspaces, folders);
  return folderId === item.folderId ? {} : { folder_id: folderId };
}
