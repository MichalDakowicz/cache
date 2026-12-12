import { effectiveScope, workspaceParam, type ScopeChoice } from '../../lib/searchScope';
import { resolveCurrent } from '../../lib/workspaceView';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { workspaceSnapshot } from './workspaceSnapshot';
import { rememberScope, storedScope, storedWorkspace, useStoredScope } from './workspaceMemory';

/**
 * The scope of the palette and of Ask: the choice in force, the workspace it names (null = all),
 * whether there is anything to choose (more than one workspace), and the name in view.
 */
export function useSearchScope() {
  const { live, current } = useCurrentWorkspace();
  const choice = effectiveScope(useStoredScope(), live.length);
  return {
    choice,
    workspace: workspaceParam(choice, current),
    multi: live.length > 1,
    name: live.find((w) => w.id === current)?.name ?? '',
    set: (next: ScopeChoice) => rememberScope(next),
  };
}

/** The workspace a question searches, for code that runs outside a screen; undefined = every one. */
export function askWorkspace(): string | undefined {
  const { all, live } = workspaceSnapshot();
  const choice = effectiveScope(storedScope(), live.length);
  return workspaceParam(choice, resolveCurrent(storedWorkspace(), all)) ?? undefined;
}
