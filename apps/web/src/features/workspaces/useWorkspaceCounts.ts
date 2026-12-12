import { useMemo } from 'react';
import type { Workspace } from '@cache/core';
import { countsOf } from '../../lib/workspaceView';
import { useSyncRows } from '../sync/useSyncRows';

/** Notes and docs per workspace, read only while `enabled` (the switcher is open). */
export function useWorkspaceCounts(all: Workspace[], enabled: boolean): Map<string, number> {
  const notes = useSyncRows('notes', enabled).rows;
  const docs = useSyncRows('docs', enabled).rows;
  return useMemo(() => countsOf([...notes, ...docs], all), [notes, docs, all]);
}
