import { useSyncExternalStore } from 'react';
import { createWorkspaceMemory, type ScopeChoice } from '@cache/core';
import { keyValue } from '../../native/storage';

/** The workspace last shown and the search scope, remembered on this phone. */
export const memory = createWorkspaceMemory(() => keyValue);

export const useStoredWorkspace = (): string | null =>
  useSyncExternalStore(memory.subscribe, memory.workspace);
export const useStoredScope = (): ScopeChoice =>
  useSyncExternalStore(memory.subscribe, memory.scope);
