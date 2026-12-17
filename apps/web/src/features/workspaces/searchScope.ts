import {
  effectiveScope,
  firstPullSettled,
  nearestLive,
  parseFolder,
  parseWorkspace,
  scopePlace,
  whenFirstPullSettled,
  type Folder,
  type Place,
  type ScopeChoice,
  type Workspace,
} from '@cache/core';
import { useFolders } from '../folders/useFolders';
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

/** Where the remembered place stands: a deleted folder reads as the nearest one above it. */
const remembered = (workspace: string | null, folder: string | null, folders: Folder[]): Place => ({
  workspace,
  folder: nearestLive(folder, folders),
});

/**
 * The scope of the palette: the choice in force, the place it names (workspace null = all,
 * folder set = "this folder"; undefined = it is not known yet, so nothing is searched), whether
 * there is anything to choose (several workspaces or a folder open), and the names in view.
 */
export function useSearchScope() {
  const { all, live, settled, current, folder } = useCurrentWorkspace();
  const folders = useFolders();
  const stored = useStoredScope();
  const workspace = useStoredWorkspace();
  const storedAt = useStoredFolder();
  return {
    choice: effectiveScope(stored, live.length, folder),
    place: scopePlace(stored, remembered(workspace, storedAt, folders), all, folders, settled),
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
