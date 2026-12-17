import { folderOfNew, placeOfNew, resolveCurrent } from '@cache/core';
import { folderSnapshot } from '../folders/folderSnapshot';
import { resolveFolder } from '../folders/resolveFolder';
import { workspaceSnapshot } from './workspaceSnapshot';
import { storedFolder, storedWorkspace } from './workspaceMemory';

/**
 * What a new note or doc adds to its first write so it lands in the workspace and folder being
 * shown. Read at the moment of submitting, before anything is awaited, so switching place while
 * the write is pending cannot move it. Empty while no workspace is known: the server then uses
 * Main; no folder at the top of a workspace.
 */
export function newItemPlace(): { workspace_id?: string; folder_id?: string } {
  const remembered = storedWorkspace();
  const workspace = resolveCurrent(remembered, workspaceSnapshot().all) ?? remembered;
  const folder = resolveFolder(storedFolder(), workspace, folderSnapshot());
  return { ...placeOfNew(workspace), ...folderOfNew(folder) };
}
