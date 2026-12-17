import { useMemo } from 'react';
import { folderTreeCounts, type Folder } from '@cache/core';
import { useSyncRows } from '../sync/useSyncRows';

/** Notes and docs in each folder, every level below it included: what the pills show. */
export function useFolderCounts(folders: Folder[]): Map<string, number> {
  // nothing is read while there is no folder to count
  const shown = folders.some((f) => f.deletedAt === null);
  const notes = useSyncRows('notes', shown).rows;
  const docs = useSyncRows('docs', shown).rows;
  return useMemo(() => folderTreeCounts([...notes, ...docs], folders), [notes, docs, folders]);
}
