import { nearestLive, type Folder } from '@cache/core';

/**
 * What Android Back does in Notes: the level to go up to, or undefined to pass (the lock screen,
 * the capture bar and the workspace top are not Back's to take here).
 */
export const backTarget = (
  up: string | null | undefined,
  state: { unlocked: boolean; capturing: boolean },
): string | null | undefined => (state.unlocked && !state.capturing ? up : undefined);

/**
 * Where Back and the pill inside a folder go: the folder above (the nearest one not deleted),
 * null for the workspace top. `undefined` at the top itself: there is no level to go up to.
 */
export function upFrom(folder: string | null, folders: Folder[]): string | null | undefined {
  if (folder === null) return undefined;
  return nearestLive(folders.find((f) => f.id === folder)?.parentId ?? null, folders);
}
