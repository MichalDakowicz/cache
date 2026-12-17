import { useEffect, useState } from 'react';
import {
  parseFolder,
  parseWorkspace,
  placeLabel,
  type Folder,
  type SearchResult,
  type Workspace,
} from '@cache/core';
import { getSyncEngine } from '../sync/syncInstance';

export const placeKey = (r: Pick<SearchResult, 'kind' | 'id'>): string => `${r.kind}:${r.id}`;

const NONE = new Map<string, string>();

/**
 * Where a result is: "School › Maths" for one in a folder, in every scope; under All the workspace
 * alone for one at the top; nothing for a top-level result of the workspace being searched.
 */
export function resultPlace(
  row: Record<string, unknown>,
  everywhere: boolean,
  workspaces: Workspace[],
  folders: Folder[],
): string | undefined {
  const folderId = typeof row.folder_id === 'string' ? row.folder_id : null;
  if (!everywhere && folderId === null) return undefined;
  const workspaceId = typeof row.workspace_id === 'string' ? row.workspace_id : null;
  return placeLabel({ workspaceId, folderId }, workspaces, folders);
}

/**
 * Where each result is from, read from this device's copy. A result the copy does not have yet is
 * left without a name. `everywhere`: the search covers every workspace.
 */
export function usePlaceNames(
  results: SearchResult[],
  enabled: boolean,
  everywhere: boolean,
): Map<string, string> {
  const [names, setNames] = useState(NONE);
  useEffect(() => {
    if (!enabled || results.length === 0) return setNames(NONE);
    let live = true;
    void (async () => {
      const engine = await getSyncEngine();
      const all = (await engine.rows('workspaces')).map(parseWorkspace);
      const folders = (await engine.rows('folders')).map(parseFolder);
      // without folders, a search of one workspace has no path to show: read nothing
      if (!everywhere && folders.length === 0) return live && setNames(NONE);
      const rows = await Promise.all(
        results.map((r) => engine.row(r.kind === 'note' ? 'notes' : 'docs', r.id)),
      );
      const next = new Map<string, string>();
      results.forEach((r, i) => {
        const row = rows[i];
        const label = row && resultPlace(row, everywhere, all, folders);
        if (label) next.set(placeKey(r), label);
      });
      if (live) setNames(next);
    })().catch(() => live && setNames(NONE));
    return () => {
      live = false;
    };
  }, [results, enabled, everywhere]);
  return names;
}
