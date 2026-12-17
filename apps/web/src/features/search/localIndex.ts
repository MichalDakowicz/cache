import { folderFilter, parseFolder, parseWorkspace, scopeFilter } from '@cache/core';
import type { SearchResult, SyncEngine, Workspace } from '@cache/core';
import { settleRows } from '../sync/settleRows';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from '../sync/syncInstance';
import { prepareLocal, searchPrepared, type LocalRows } from './offlineSearch';

interface Entry {
  engine: SyncEngine;
  rows: Promise<LocalRows> | null;
  stop: () => void;
}
let current: Entry | null = null;

// a signed-out device keeps no text, not even in here
subscribeLocalCopy(() => {
  if (!isLocalCopyGone()) return;
  current?.stop();
  current = null;
});

/** The searchable rows, read once per change of the copy instead of once per keystroke. */
async function preparedRows(): Promise<LocalRows> {
  const engine = await getSyncEngine();
  if (current?.engine !== engine) {
    current?.stop();
    const entry: Entry = { engine, rows: null, stop: () => undefined };
    entry.stop = engine.subscribe(() => {
      entry.rows = null;
    });
    current = entry;
  }
  const entry = current;
  if (!entry.rows) {
    const rows = Promise.all([
      engine.rows('notes'),
      engine.rows('docs'),
      engine.rows('workspaces'),
    ]).then(([notes, docs, spaces]) => {
      // an item of a workspace deleted "with its notes" is in the trash, so it is not found
      const places = spaces.map(parseWorkspace);
      return prepareLocal(settleRows(notes, places), settleRows(docs, places));
    });
    entry.rows = rows;
    rows.catch(() => {
      if (entry.rows === rows) entry.rows = null;
    });
  }
  return entry.rows;
}

/** The ids of the notes and docs in a folder or below it, as a delete not yet pulled leaves them. */
async function idsIn(
  engine: SyncEngine,
  folder: string,
  workspaces: Workspace[],
): Promise<Set<string>> {
  const [notes, docs, folderRows] = await Promise.all([
    engine.rows('notes'),
    engine.rows('docs'),
    engine.rows('folders'),
  ]);
  const inside = folderFilter(folder, folderRows.map(parseFolder));
  return new Set(
    [...settleRows(notes, workspaces), ...settleRows(docs, workspaces)]
      .filter(inside)
      .map((r) => r.id),
  );
}

/**
 * `workspace` keeps one workspace's rows (null: everything on this device); `folder` only the
 * ones in that folder or below it.
 */
export async function searchHere(
  query: string,
  limit: number,
  workspace: string | null = null,
  folder: string | null = null,
): Promise<SearchResult[]> {
  const rows = await preparedRows();
  if (workspace === null && folder === null) return searchPrepared(query, rows, limit);
  const engine = await getSyncEngine();
  const all = (await engine.rows('workspaces')).map(parseWorkspace);
  const inWorkspace = workspace === null ? () => true : scopeFilter(workspace, all);
  const inside = folder === null ? null : await idsIn(engine, folder, all);
  return searchPrepared(
    query,
    rows,
    limit,
    (row) => inWorkspace(row) && (inside === null || inside.has(row.id)),
  );
}
