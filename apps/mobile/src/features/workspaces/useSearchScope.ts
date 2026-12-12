import { effectiveScope, workspaceParam } from '@cache/core';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { memory, useStoredScope } from './workspaceMemory';

/**
 * The scope of search: the choice in force, the workspace it names (null = all of them), and
 * whether there is anything to choose (more than one workspace).
 */
export function useSearchScope() {
  const { live, current } = useCurrentWorkspace();
  const choice = effectiveScope(useStoredScope(), live.length);
  return {
    choice,
    workspace: workspaceParam(choice, current),
    multi: live.length > 1,
    set: memory.rememberScope,
  };
}
