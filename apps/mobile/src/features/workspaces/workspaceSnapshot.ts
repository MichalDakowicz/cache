import type { Workspace } from '@cache/core';
import { onForget } from '../sync/forgetHooks';

export interface WorkspaceSnapshot {
  all: Workspace[];
  live: Workspace[];
}

const NONE: WorkspaceSnapshot = { all: [], live: [] };
let snapshot = NONE;

/** The workspaces as the screen last saw them, for actions that run outside React. */
export const workspaceSnapshot = (): WorkspaceSnapshot => snapshot;
export const publishWorkspaces = (next: WorkspaceSnapshot): void => {
  snapshot = next;
};

// a copy that is gone has no workspaces: a reconnect must not place a note in the old Main
onForget(() => publishWorkspaces(NONE));
