import { byName, type Folder } from './model';

/** The live folders at one level of a workspace, by name; `parentId` null is the workspace top. */
export const childrenOf = (
  folders: Folder[],
  workspaceId: string,
  parentId: string | null,
): Folder[] =>
  folders
    .filter((f) => f.deletedAt === null && f.workspaceId === workspaceId && f.parentId === parentId)
    .sort(byName);

const find = (folders: Folder[], id: string | null): Folder | undefined =>
  id === null ? undefined : folders.find((f) => f.id === id);

/**
 * The folders from the top of the workspace down to this one ("School › Maths" is [School, Maths]
 * minus the workspace). Deleted folders are included, so Trash can still name where an item was.
 * A folder this device does not know stops the walk; a loop (never made by the server) too.
 */
export function folderPath(id: string | null, folders: Folder[]): Folder[] {
  const path: Folder[] = [];
  for (
    let f = find(folders, id);
    f && path.length <= folders.length;
    f = find(folders, f.parentId)
  ) {
    path.unshift(f);
  }
  return path;
}

/** "School › Maths": the workspace's name, then each folder's. */
export const pathLabel = (workspaceName: string, path: Folder[]): string =>
  [workspaceName, ...path.map((f) => f.name)].join(' › ');

/** Every folder below this one, at any depth, not the folder itself. Deleted folders are skipped. */
export function descendantsOf(id: string, folders: Folder[]): Set<string> {
  const found = new Set<string>();
  const queue = [id];
  while (queue.length > 0) {
    const parent = queue.shift();
    for (const f of folders) {
      if (f.parentId !== parent || f.deletedAt !== null || found.has(f.id) || f.id === id) continue;
      found.add(f.id);
      queue.push(f.id);
    }
  }
  return found;
}

/** The folder and everything below it: what a "This folder" search covers. */
export const withDescendants = (id: string, folders: Folder[]): Set<string> =>
  new Set([id, ...descendantsOf(id, folders)]);
