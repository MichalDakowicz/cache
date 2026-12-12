import { useMemo } from 'react';
import { countsOf } from '@cache/core';
import { useNotes } from '../notes/useNotes';
import { useSyncRows } from '../sync/useSyncRows';

/** Notes and docs per workspace; read only by what is open (the switcher, a Move list). */
export function useWorkspaceCounts(): Map<string, number> {
  const { rows, workspaces } = useNotes();
  const docs = useSyncRows('docs').rows;
  return useMemo(() => countsOf([...rows, ...docs], workspaces.all), [rows, docs, workspaces]);
}
