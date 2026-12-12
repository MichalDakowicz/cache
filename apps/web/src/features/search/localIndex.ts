import { parseWorkspace, scopeFilter } from '@cache/core';
import type { SearchResult, SyncEngine } from '@cache/core';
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
    const rows = Promise.all([engine.rows('notes'), engine.rows('docs')]).then(([notes, docs]) =>
      prepareLocal(notes, docs),
    );
    entry.rows = rows;
    rows.catch(() => {
      if (entry.rows === rows) entry.rows = null;
    });
  }
  return entry.rows;
}

/** `workspace` keeps one workspace's rows; null searches everything on this device. */
export async function searchHere(
  query: string,
  limit: number,
  workspace: string | null = null,
): Promise<SearchResult[]> {
  const rows = await preparedRows();
  if (workspace === null) return searchPrepared(query, rows, limit);
  const all = (await (await getSyncEngine()).rows('workspaces')).map(parseWorkspace);
  return searchPrepared(query, rows, limit, scopeFilter(workspace, all));
}
