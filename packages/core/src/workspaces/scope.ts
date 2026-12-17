import type { Folder } from '../folders/model';
import { resolvePlace, type Place } from '../folders/place';
import type { Workspace } from './model';
import { liveOf, resolveCurrent } from './view';

/**
 * Where a search or a question looks: the open folder (and the ones below it), the workspace in
 * view ('this', as it was stored before folders), or every workspace.
 */
export type ScopeChoice = 'folder' | 'this' | 'all';

export const parseScope = (raw: string | null): ScopeChoice =>
  raw === 'all' || raw === 'folder' ? raw : 'this';

/**
 * The scope in force: with only Main and no folder open there is nothing to choose, so it is
 * always this workspace (inside a folder the control shows All too, and All holds); "this folder" needs a folder to be open, and holds on any number of
 * workspaces. Before the workspaces are on this device (none yet) the remembered choice stands.
 */
export function effectiveScope(
  stored: ScopeChoice,
  workspaces: number,
  folder: string | null = null,
): ScopeChoice {
  if (stored === 'folder') return folder === null ? 'this' : 'folder';
  return workspaces === 1 && folder === null ? 'this' : stored;
}

/** What the search calls take: the workspace id, or null for all of them. */
export const workspaceParam = (choice: ScopeChoice, current: string | null): string | null =>
  choice === 'all' ? null : current;

/** The folder a search or question carries: the open one for "this folder", else none. */
export const folderParam = (choice: ScopeChoice, current: string | null): string | null =>
  choice === 'folder' ? current : null;

/**
 * The workspace a search or question carries: its id, null for every workspace, or undefined while
 * "this workspace" is not known yet (nothing remembered, workspaces not pulled): the request waits
 * instead of going out unscoped. `settled`: the first pull is over, so a device whose server has
 * no workspaces has nothing to wait for and everything is in its one place.
 */
export function scopeTarget(
  stored: ScopeChoice,
  remembered: string | null,
  all: Workspace[],
  settled: boolean,
): string | null | undefined {
  if (effectiveScope(stored, liveOf(all).length) === 'all') return null;
  const id = resolveCurrent(remembered, all) ?? remembered;
  return id ?? (settled ? null : undefined);
}

/**
 * Workspace and folder a search or question carries, or undefined while the place it names is not
 * known yet (the request waits rather than going out wider than asked). `folders`: this device's
 * folders; a remembered folder that is gone or deleted narrows to its workspace.
 */
export function scopePlace(
  stored: ScopeChoice,
  remembered: Place,
  all: Workspace[],
  folders: Folder[],
  settled: boolean,
): Place | undefined {
  const here = resolvePlace(remembered.workspace, remembered.folder, all, folders);
  const choice = effectiveScope(stored, liveOf(all).length, here.folder);
  const waits =
    stored === 'folder' &&
    remembered.folder !== null &&
    !settled &&
    !folders.some((f) => f.id === remembered.folder);
  // All is honoured wherever the control offers it, so it is decided here, not by scopeTarget
  const workspace =
    choice === 'all' ? null : scopeTarget('this', remembered.workspace, all, settled);
  if (workspace === undefined || waits) return undefined;
  return { workspace, folder: folderParam(choice, here.folder) };
}
