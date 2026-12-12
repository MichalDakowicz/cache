import { useEffect } from 'react';
import { calm, CLOSE_MS } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { useWorkspaces } from './useWorkspaces';
import { WorkspaceDeleteSheet } from './WorkspaceDeleteSheet';
import { WorkspaceSheet } from './WorkspaceSheet';
import {
  closeWorkspaceSheet,
  mountWorkspaceSheets,
  useWorkspaceSheet,
} from './workspaceSheetStore';
import { createWorkspace, deleteWorkspace, renameWorkspace } from './workspaceWork';

/** The workspace dialogs, opened from the switcher and from the Move menus. */
export function WorkspaceSheets() {
  const request = useWorkspaceSheet();
  const { shown, closing } = usePresence(request, calm() ? 0 : CLOSE_MS);
  const { live } = useWorkspaces();
  const target = shown && shown.kind !== 'new' ? live.find((w) => w.id === shown.id) : undefined;
  const gone = shown !== null && shown.kind !== 'new' && !target && live.length > 0;

  useEffect(() => mountWorkspaceSheets(), []);

  // the workspace was deleted on another device while its sheet was open
  useEffect(() => {
    if (gone && !closing) closeWorkspaceSheet();
  }, [gone, closing]);

  if (!shown) return null;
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
      name={target.name}
      mainName={live.find((w) => w.isMain)?.name ?? ''}
      count={shown.count}
      closing={closing}
      onClose={closeWorkspaceSheet}
      onDelete={(contents) => void deleteWorkspace(target.id, contents, shown.count)}
    />
  );
}
