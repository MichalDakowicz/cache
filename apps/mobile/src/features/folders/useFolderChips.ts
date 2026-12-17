import { useMemo } from 'react';
import { childrenOf, type Folder } from '@cache/core';
import { useNotes } from '../notes/useNotes';
import { useCurrentWorkspace } from '../workspaces/useCurrentWorkspace';

export interface Chip {
  folder: Folder;
  /** Notes and docs in it and every folder below it. */
  count: number;
}

/** The subfolders of the open level by name, each with its whole-subtree count (board 40). */
export function useFolderChips(): Chip[] {
  const { current, folder, folders } = useCurrentWorkspace();
  const counts = useNotes().folderCounts;
  return useMemo(
    () =>
      current === null
        ? []
        : childrenOf(folders, current, folder).map((f) => ({
            folder: f,
            count: counts.get(f.id) ?? 0,
          })),
    [current, folder, folders, counts],
  );
}
