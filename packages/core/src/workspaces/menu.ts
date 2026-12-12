import type { Workspace } from './model';

/** The title line of a workspace's menu; an empty name reads "Workspace". */
export const workspaceHead = (w: Pick<Workspace, 'name'>): string => w.name || 'Workspace';

/** Main can be renamed, never deleted. */
export const canDelete = (w: Pick<Workspace, 'isMain'>): boolean => !w.isMain;

/** Where an item can go: every live workspace but the one it is in. */
export const moveTargets = (live: Workspace[], placeId: string | null): Workspace[] =>
  live.filter((w) => w.id !== placeId);

export const moveHead = (title: string): string => `Move “${title}” to`;
