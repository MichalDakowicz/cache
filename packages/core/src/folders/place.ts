import { resolveCurrent } from '../workspaces/view';
import type { Workspace } from '../workspaces/model';
import type { Folder } from './model';

/** Where the person is: a workspace and, inside it, a folder (null: the workspace top). */
export interface Place {
  workspace: string | null;
  folder: string | null;
}

/**
 * The remembered place while it still exists: the workspace (else Main), and the folder only when
 * it is alive and in that workspace, else the workspace top. Null workspace until Main is here.
 */
export function resolvePlace(
  storedWorkspace: string | null,
  storedFolder: string | null,
  workspaces: Workspace[],
  folders: Folder[],
): Place {
  const workspace = resolveCurrent(storedWorkspace, workspaces);
  const kept = folders.find((f) => f.id === storedFolder);
  const folder = kept && kept.deletedAt === null && kept.workspaceId === workspace ? kept.id : null;
  return { workspace, folder };
}

/** The folder_id a new note or doc is made with: none at the workspace top. */
export const folderOfNew = (folder: string | null): { folder_id?: string } =>
  folder === null ? {} : { folder_id: folder };
