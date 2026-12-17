import { FolderChipMenu } from '../folders/FolderChipMenu';
import { FolderDeleteDialog } from '../folders/FolderDeleteDialog';
import { FolderNameDialog } from '../folders/FolderNameDialog';
import { MoveSheet } from './MoveSheet';
import { WorkspaceDeleteDialog } from './WorkspaceDeleteDialog';
import { WorkspaceNameDialog } from './WorkspaceNameDialog';
import { WorkspaceSheet } from './WorkspaceSheet';

/** Everything the workspaces and folders open: the switcher, the Move list, the cards and the chip menu. */
export function WorkspaceHost() {
  return (
    <>
      <WorkspaceSheet />
      <MoveSheet />
      <WorkspaceNameDialog />
      <WorkspaceDeleteDialog />
      <FolderChipMenu />
      <FolderNameDialog />
      <FolderDeleteDialog />
    </>
  );
}
