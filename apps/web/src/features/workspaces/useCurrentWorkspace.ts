import { useEffect, useMemo } from 'react';
import { inWorkspace, resolveCurrent, type Placed } from '@cache/core';
import { useWorkspaces } from './useWorkspaces';
import { publishWorkspaces } from './workspaceSnapshot';
import { rememberWorkspace, useStoredWorkspace } from './workspaceMemory';

/**
 * The workspace being shown. It is the one remembered on this device; when that one is deleted
 * (here or on another device) it falls back to Main without a word. `keep` narrows a list of notes
 * or docs to it, and shows everything while Main is not known yet.
 */
export function useCurrentWorkspace() {
  const { all, live, settled } = useWorkspaces();
  const current = resolveCurrent(useStoredWorkspace(), all);
  useEffect(() => publishWorkspaces({ all, live }), [all, live]);
  const keep = useMemo(
    () =>
      <T extends Placed>(items: T[]): T[] =>
        inWorkspace(items, current, all),
    [current, all],
  );
  return { all, live, settled, current, keep, select: rememberWorkspace };
}

export type CurrentWorkspace = ReturnType<typeof useCurrentWorkspace>;
