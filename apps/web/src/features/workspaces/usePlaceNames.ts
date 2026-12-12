import { useEffect, useState } from 'react';
import { parseWorkspace, type SearchResult } from '@cache/core';
import { nameOfPlace } from '../../lib/workspaceView';
import { getSyncEngine } from '../sync/syncInstance';

export const placeKey = (r: Pick<SearchResult, 'kind' | 'id'>): string => `${r.kind}:${r.id}`;

const NONE = new Map<string, string>();

/**
 * Which workspace each result is from, read from this device's copy. Only asked for while the
 * search covers every workspace; a result the copy does not have yet is left without a name.
 */
export function usePlaceNames(results: SearchResult[], enabled: boolean): Map<string, string> {
  const [names, setNames] = useState(NONE);
  useEffect(() => {
    if (!enabled || results.length === 0) return setNames(NONE);
    let live = true;
    void (async () => {
      const engine = await getSyncEngine();
      const all = (await engine.rows('workspaces')).map(parseWorkspace);
      const next = new Map<string, string>();
      for (const r of results) {
        const row = await engine.row(r.kind === 'note' ? 'notes' : 'docs', r.id);
        const id = row?.workspace_id;
        if (row)
          next.set(
            placeKey(r),
            nameOfPlace({ workspaceId: typeof id === 'string' ? id : null }, all),
          );
      }
      if (live) setNames(next);
    })().catch(() => live && setNames(NONE));
    return () => {
      live = false;
    };
  }, [results, enabled]);
  return names;
}
