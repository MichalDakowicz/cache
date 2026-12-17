import { useEffect } from 'react';
import { folderDeleteSub, folderDeleteTitle, moveUpLabel } from '@cache/core';
import { closeWorkspaceSheet, type FolderSheetRequest } from '../workspaces/workspaceSheetStore';
import { useWorkspaces } from '../workspaces/useWorkspaces';
import { WorkspaceDeleteSheet } from '../workspaces/WorkspaceDeleteSheet';
import { WorkspaceSheet } from '../workspaces/WorkspaceSheet';
import { createFolder, deleteFolder, renameFolder } from './folderWork';
import { useFolders } from './useFolders';

/** The folder dialogs: New folder, Rename folder and the delete card. */
export function FolderSheets({ shown, closing }: { shown: FolderSheetRequest; closing: boolean }) {
  const folders = useFolders();
  const { live } = useWorkspaces();
  const target = shown.kind === 'folder-new' ? undefined : folders.find((f) => f.id === shown.id);
  // the folder was deleted on another device while its sheet was open
  const gone = shown.kind !== 'folder-new' && folders.length > 0 && target?.deletedAt !== null;
  useEffect(() => {
    if (gone && !closing) closeWorkspaceSheet();
  }, [gone, closing]);

  if (shown.kind === 'folder-new') {
    return (
      <WorkspaceSheet
        folder
        renaming={null}
        closing={closing}
        onClose={closeWorkspaceSheet}
        onDone={(name) => void createFolder(shown.workspace, shown.parent, name, shown.move)}
      />
    );
  }
  if (!target || gone) return null;
  if (shown.kind === 'folder-rename') {
    return (
      <WorkspaceSheet
        key={target.id}
        folder
        renaming={target.name}
        closing={closing}
        onClose={closeWorkspaceSheet}
        onDone={(name) => void renameFolder(target.id, name)}
      />
    );
  }
  const up =
    folders.find((f) => f.id === target.parentId)?.name ??
    live.find((w) => w.id === target.workspaceId)?.name ??
    '';
  return (
    <WorkspaceDeleteSheet
      key={target.id}
      label="Delete folder"
      title={folderDeleteTitle(target.name)}
      sub={folderDeleteSub(shown.plan.items, shown.plan.folders)}
      moveText={moveUpLabel(up)}
      closing={closing}
      onClose={closeWorkspaceSheet}
      onDelete={(contents) => void deleteFolder(target.id, contents, shown.plan.items)}
    />
  );
}
