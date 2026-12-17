import {
  firstPullSettled,
  parseFolder,
  parseWorkspace,
  scopePlace,
  whenFirstPullSettled,
  type Place,
  type ScopeChoice,
  type Workspace,
} from '@cache/core';
import { pickScope, remembered } from './pickScope';
import { getSyncEngine } from '../sync/syncInstance';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import {
  rememberScope,
  storedFolder,
  storedScope,
  storedWorkspace,
  useStoredFolder,
  useStoredScope,
  useStoredWorkspace,
} from './workspaceMemory';

/** The scope of the palette: see `pickScope`, plus whether there is anything to choose and the names in view. */
export function useSearchScope() {
  const { all, live, settled, current, folder, folders } = useCurrentWorkspace();
  const stored = useStoredScope();
  const workspace = useStoredWorkspace();
  const storedAt = useStoredFolder();
  const { choice, place } = pickScope(
    stored,
    { workspace, folder: storedAt },
    all,
    folders,
    settled,
    folder,
  );
  return {
    choice,
    place,
    multi: live.length > 1,
    inFolder: folder !== null,
    name: live.find((w) => w.id === current)?.name ?? '',
    folderName: folders.find((f) => f.id === folder)?.name ?? '',
    set: (next: ScopeChoice) => rememberScope(next),
  };
}

/**
 * The place a question searches (workspace null: every one; folder set: only that one), read when
 * it is submitted. While "this workspace" or "this folder" is not known yet it waits for the first
 * pull instead of going out wider than asked.
 */
export async function resolveAskScope(): Promise<Place> {
  // what was chosen is read before anything waits: it is the choice at the moment of asking
  const stored = storedScope();
  const at = { workspace: storedWorkspace(), folder: storedFolder() };
  const read = async (settled: boolean): Promise<Place | undefined> => {
    const engine = await getSyncEngine().catch(() => null);
    const rows = async (table: 'workspaces' | 'folders') =>
      engine ? await engine.rows(table).catch(() => []) : [];
    const all: Workspace[] = (await rows('workspaces')).map(parseWorkspace);
    const folders = (await rows('folders')).map(parseFolder);
    return scopePlace(stored, remembered(at.workspace, at.folder, folders), all, folders, settled);
  };
  const first = await read(firstPullSettled());
  if (first !== undefined) return first;
  await whenFirstPullSettled();
  return (await read(true)) ?? { workspace: null, folder: null };
}
