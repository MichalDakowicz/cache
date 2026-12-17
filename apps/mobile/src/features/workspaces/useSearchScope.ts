import { firstPullSettled, pickScope } from '@cache/core';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { memory, useStoredFolder, useStoredScope, useStoredWorkspace } from './workspaceMemory';

/**
 * The scope of search: the choice shown and the place it names (workspace null = all of them;
 * undefined = "this workspace" or "this folder" is not known yet, so the search waits instead of
 * going out wider than asked), and whether there is anything to choose (more than one workspace,
 * or a folder open).
 */
export function useSearchScope() {
  const { all, live, folders, folder } = useCurrentWorkspace();
  const stored = useStoredScope();
  const { choice, place } = pickScope(
    stored,
    { workspace: useStoredWorkspace(), folder: useStoredFolder() },
    all,
    folders,
    firstPullSettled(),
    folder,
  );
  return {
    choice,
    place,
    multi: live.length > 1 || folder !== null,
    inFolder: folder !== null,
    set: memory.rememberScope,
  };
}
