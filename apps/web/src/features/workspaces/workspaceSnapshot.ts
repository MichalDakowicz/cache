import type { Workspace } from '@cache/core';

export interface WorkspaceSnapshot {
  all: Workspace[];
  live: Workspace[];
}

const NONE: WorkspaceSnapshot = { all: [], live: [] };
let snapshot: WorkspaceSnapshot = NONE;

/** The workspaces as the screen last saw them, for menus and actions that are built outside React. */
export const workspaceSnapshot = (): WorkspaceSnapshot => snapshot;
export const publishWorkspaces = (next: WorkspaceSnapshot): void => {
  snapshot = next;
};
export const resetWorkspaceSnapshot = (): void => {
  snapshot = NONE;
};
