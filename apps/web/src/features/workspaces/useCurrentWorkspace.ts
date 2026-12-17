import { useEffect, useMemo } from 'react';
import { useToast } from '../../lib/toast';
import {
  confirmedFallback,
  inWorkspace,
  itemsOfLevel,
  resolveCurrent,
  resolveFolder,
  type InFolder,
  type Placed,
} from '@cache/core';
import { publishFolders } from '../folders/folderSnapshot';
import { useFolders } from '../folders/useFolders';
import { useWorkspaces } from './useWorkspaces';
import { publishWorkspaces } from './workspaceSnapshot';
import {
  rememberFolder,
  rememberWorkspace,
  useStoredFolder,
  useStoredWorkspace,
} from './workspaceMemory';

/**
 * The workspace being shown, and the folder open in it (null: its top). The workspace is the one
 * remembered on this device; when that one is deleted (here or on another device) it falls back to
 * Main without a word. A folder that is deleted falls back to the nearest one above it, then to
 * the top. `keep` narrows a list of notes or docs to the workspace, `level` to what sits loose at
 * the open level; both show everything while Main is not known yet.
 */
export function useCurrentWorkspace() {
  const { all, live, settled } = useWorkspaces();
  const folders = useFolders();
  const current = resolveCurrent(useStoredWorkspace(), all);
  const stored = useStoredFolder();
  const folder = resolveFolder(stored, current, folders);
  useEffect(() => publishWorkspaces({ all, live }), [all, live]);
  useEffect(() => publishFolders(folders), [folders]);
  // a folder that is deleted stays deleted in memory too: a restore later does not pull us back in.
  // Not while its Undo is on screen: Undo then returns into the folder, as it did before.
  const shown = useToast();
  const undoing = shown?.open === true && shown.action?.label === 'Undo';
  useEffect(() => {
    if (undoing) return;
    const to = confirmedFallback(stored, folder, folders);
    if (to !== undefined) rememberFolder(to);
  }, [stored, folder, folders, undoing]);
  const keep = useMemo(
    () =>
      <T extends Placed>(items: T[]): T[] =>
        inWorkspace(items, current, all),
    [current, all],
  );
  const level = useMemo(
    () =>
      <T extends Placed & InFolder>(items: T[]): T[] =>
        itemsOfLevel(inWorkspace(items, current, all), folder, folders),
    [current, all, folder, folders],
  );
  return {
    all,
    live,
    settled,
    current,
    folder,
    folders,
    keep,
    level,
    select: rememberWorkspace,
    openFolder: rememberFolder,
  };
}

export type CurrentWorkspace = ReturnType<typeof useCurrentWorkspace>;
