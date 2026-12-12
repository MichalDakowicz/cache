import { MoveSheet } from './MoveSheet';
import { WorkspaceDeleteDialog } from './WorkspaceDeleteDialog';
import { WorkspaceNameDialog } from './WorkspaceNameDialog';
import { WorkspaceSheet } from './WorkspaceSheet';

/** Everything the workspaces open: the switcher, the Move list and the two cards. */
export function WorkspaceHost() {
  return (
    <>
      <WorkspaceSheet />
      <MoveSheet />
      <WorkspaceNameDialog />
      <WorkspaceDeleteDialog />
    </>
  );
}
