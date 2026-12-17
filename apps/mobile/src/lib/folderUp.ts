import { nearestLive, type Folder } from '@cache/core';

/**
 * Where Back and the pill inside a folder go: the folder above (the nearest one not deleted),
 * null for the workspace top. `undefined` at the top itself: there is no level to go up to.
 */
export function upFrom(folder: string | null, folders: Folder[]): string | null | undefined {
  if (folder === null) return undefined;
  return nearestLive(folders.find((f) => f.id === folder)?.parentId ?? null, folders);
}
