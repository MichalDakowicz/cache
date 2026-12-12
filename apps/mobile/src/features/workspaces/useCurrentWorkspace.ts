import { resolveCurrent } from '@cache/core';
import { useNotes } from '../notes/useNotes';
import { useStoredWorkspace } from './workspaceMemory';

/**
 * The workspace being shown: the one remembered on this phone, or Main when that one is deleted
 * (here or on another device) or none is remembered. Null until Main is on this phone.
 */
export function useCurrentWorkspace() {
  const { all, live } = useNotes().workspaces;
  const current = resolveCurrent(useStoredWorkspace(), all);
  return { all, live, current, name: live.find((w) => w.id === current)?.name ?? '' };
}
