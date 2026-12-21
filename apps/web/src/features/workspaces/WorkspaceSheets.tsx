import { useEffect } from 'react';
import { deleteSub, deleteTitle } from '@cache/core';
import { calm, CLOSE_MS } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { FolderSheets } from '../folders/FolderSheets';
import { useAppEvent } from '../../lib/appEvents';
import { newItemPlace } from './newItemPlace';
import { useWorkspaces } from './useWorkspaces';
import { WorkspaceDeleteSheet } from './WorkspaceDeleteSheet';
import { WorkspaceSheet } from './WorkspaceSheet';
import {
  closeWorkspaceSheet,
  isFolderRequest,
  mountWorkspaceSheets,
  openWorkspaceSheet,
  useWorkspaceSheet,
} from './workspaceSheetStore';
import { createWorkspace, deleteWorkspace, renameWorkspace } from './workspaceWork';

/** The workspace dialogs, opened from the switcher and from the Move menus. */
export function WorkspaceSheets() {
  const request = useWorkspaceSheet();
  const { shown, closing } = usePresence(request, calm() ? 0 : CLOSE_MS);
  const { live } = useWorkspaces();
  const own = shown && !isFolderRequest(shown) ? shown : null;
  const target = own && own.kind !== 'new' ? live.find((w) => w.id === own.id) : undefined;
  const gone = own !== null && own.kind !== 'new' && !target && live.length > 0;

  useEffect(() => mountWorkspaceSheets(), []);

  // asked for from the page menu: a folder in the place being shown
  useAppEvent('new-folder', () => {
    const { workspace_id, folder_id } = newItemPlace();
    if (workspace_id)
      openWorkspaceSheet({
        kind: 'folder-new',
        workspace: workspace_id,
        parent: folder_id ?? null,
      });
  });

  // the workspace was deleted on another device while its sheet was open
  useEffect(() => {
    if (gone && !closing) closeWorkspaceSheet();
  }, [gone, closing]);

  if (!shown) return null;
  if (isFolderRequest(shown)) return <FolderSheets shown={shown} closing={closing} />;
  if (shown.kind === 'new') {
    return (
      <WorkspaceSheet
        renaming={null}
        closing={closing}
        onClose={closeWorkspaceSheet}
        onDone={(name) => void createWorkspace(name, shown.move)}
      />
    );
  }
  if (!target) return null;
  if (shown.kind === 'rename') {
    return (
      <WorkspaceSheet
        key={target.id}
        renaming={target.name}
        closing={closing}
        onClose={closeWorkspaceSheet}
        onDone={(name) => void renameWorkspace(target.id, name)}
      />
    );
  }
  return (
    <WorkspaceDeleteSheet
      key={target.id}
      label="Delete workspace"
      title={deleteTitle(target.name)}
      sub={deleteSub(shown.count)}
      moveText={`Move them to ${live.find((w) => w.isMain)?.name ?? ''}`}
      closing={closing}
      onClose={closeWorkspaceSheet}
      onDelete={(contents) => void deleteWorkspace(target.id, contents, shown.count)}
    />
  );
}
