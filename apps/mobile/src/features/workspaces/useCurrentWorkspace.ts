import { useEffect, useMemo } from 'react';
import {
  confirmedFallback,
  inWorkspace,
  itemsOfLevel,
  mainIdOf,
  resolveCurrent,
  resolveFolder,
  type InFolder,
  type Placed,
} from '@cache/core';
import { useNotes } from '../notes/useNotes';
import { memory, useStoredFolder, useStoredWorkspace } from './workspaceMemory';

/**
 * The workspace being shown: the one remembered on this phone, or Main when that one is deleted
 * (here or on another device) or none is remembered; and the folder open in it (null: its top),
 * the remembered one or the nearest above it that is not deleted. Null until Main is on this phone.
 */
export function useCurrentWorkspace() {
  const { workspaces, folders } = useNotes();
  const { all, live } = workspaces;
  const current = resolveCurrent(useStoredWorkspace(), all);
  const stored = useStoredFolder();
  const folder = resolveFolder(stored, current, folders);
  // a folder that is deleted stays deleted in memory too: a restore later does not pull us back in
  useEffect(() => {
    const to = confirmedFallback(stored, folder, folders);
    if (to !== undefined) memory.rememberFolder(to);
  }, [stored, folder, folders]);
  // the notes or docs loose at the open level of the workspace shown
  const level = useMemo(
    () =>
      <T extends Placed & InFolder>(items: T[]): T[] =>
        itemsOfLevel(inWorkspace(items, current, all), folder, folders),
    [current, all, folder, folders],
  );
  return {
    all,
    live,
    folders,
    current,
    folder,
    level,
    name: live.find((w) => w.id === current)?.name ?? '',
    // before the first pull Main is not here: nothing can be switched or created yet
    ready: mainIdOf(live) !== null,
  };
}
