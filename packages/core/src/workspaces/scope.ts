import type { Workspace } from './model';
import { liveOf, resolveCurrent } from './view';

/** Where a search or a question looks: the workspace in view, or every workspace. */
export type ScopeChoice = 'this' | 'all';

export const parseScope = (raw: string | null): ScopeChoice => (raw === 'all' ? 'all' : 'this');

/**
 * The scope in force: with only Main there is nothing to choose, so it is always this workspace.
 * Before the workspaces are on this device (none yet) the remembered choice stands.
 */
export const effectiveScope = (stored: ScopeChoice, workspaces: number): ScopeChoice =>
  workspaces === 1 ? 'this' : stored;

/** What the search calls take: the workspace id, or null for all of them. */
export const workspaceParam = (choice: ScopeChoice, current: string | null): string | null =>
  choice === 'all' ? null : current;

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
