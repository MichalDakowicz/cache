import { effectiveScope, firstPullSettled, scopeTarget } from '@cache/core';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { memory, useStoredScope, useStoredWorkspace } from './workspaceMemory';

/**
 * The scope of search: the choice in force, the workspace it names (null = all of them, undefined
 * = "this workspace" is not known yet, so the search waits instead of going out unscoped), and
 * whether there is anything to choose (more than one workspace).
 */
export function useSearchScope() {
  const { all, live } = useCurrentWorkspace();
  const stored = useStoredScope();
  const remembered = useStoredWorkspace();
  return {
    choice: effectiveScope(stored, live.length),
    workspace: scopeTarget(stored, remembered, all, firstPullSettled()),
    multi: live.length > 1,
    set: memory.rememberScope,
  };
}
