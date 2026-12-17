import {
  folderOfNew,
  placeOfNew,
  resolveCurrent,
  resolveFolder,
  type Folder,
  type Workspace,
} from '@cache/core';

/**
 * What a new note or doc adds to its first write: the workspace shown and, inside it, the folder
 * open. Empty while Main is not on this phone yet (the server then puts it in Main), and no folder
 * at a workspace's top or when the remembered one is deleted.
 */
export const placeOfNewItem = (
  workspace: string | null,
  folder: string | null,
  all: Workspace[],
  folders: Folder[],
): { workspace_id?: string; folder_id?: string } => {
  const current = resolveCurrent(workspace, all);
  return { ...placeOfNew(current), ...folderOfNew(resolveFolder(folder, current, folders)) };
};
