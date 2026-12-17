import { useMemo } from 'react';
import { folderTreeCounts, type Folder } from '@cache/core';
import { useSyncRows } from '../sync/useSyncRows';

/** Notes and docs in each folder, every level below it included: what the pills show. */
export function useFolderCounts(folders: Folder[]): Map<string, number> {
  const notes = useSyncRows('notes', true).rows;
  const docs = useSyncRows('docs', true).rows;
  return useMemo(() => folderTreeCounts([...notes, ...docs], folders), [notes, docs, folders]);
}
