import { nearestLive } from './settle';
import type { Folder } from './model';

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

/**
 * What to remember in place of `stored` once the data confirms that folder is deleted: the fallback
 * the screen already shows (undefined: nothing to change). An id this device has not seen yet is
 * left alone, it may only be waiting for the pull; so a later restore does not jump back into it.
 */
export function confirmedFallback(
  stored: string | null,
  resolved: string | null,
  folders: Folder[],
): string | null | undefined {
  if (stored === null || stored === resolved) return undefined;
  return folders.find((f) => f.id === stored)?.deletedAt != null ? resolved : undefined;
}
