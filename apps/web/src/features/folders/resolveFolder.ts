import { nearestLive, type Folder } from '@cache/core';

/**
 * The folder open in `workspace`: the remembered one, or the nearest one above it that is not
 * deleted; null (the workspace top) when it is gone, unknown or in another workspace.
 */
export function resolveFolder(
  stored: string | null,
  workspace: string | null,
  folders: Folder[],
): string | null {
  const near = nearestLive(stored, folders);
  return folders.find((f) => f.id === near && f.workspaceId === workspace)?.id ?? null;
}
