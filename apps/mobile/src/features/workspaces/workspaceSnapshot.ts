import type { Workspace } from '@cache/core';

export interface WorkspaceSnapshot {
  all: Workspace[];
  live: Workspace[];
}

let snapshot: WorkspaceSnapshot = { all: [], live: [] };

/** The workspaces as the screen last saw them, for actions that run outside React. */
export const workspaceSnapshot = (): WorkspaceSnapshot => snapshot;
export const publishWorkspaces = (next: WorkspaceSnapshot): void => {
  snapshot = next;
};
