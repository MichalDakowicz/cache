import { useSyncExternalStore } from 'react';
import { createWorkspaceMemory, type ScopeChoice } from '@cache/core';

const memory = createWorkspaceMemory(() => localStorage);

/** The workspace last shown on this device; kept in memory when storage refuses. */
export const storedWorkspace = memory.workspace;
export const rememberWorkspace = memory.remember;

/** "This workspace" or "All" for search and Ask, remembered per device. */
export const storedScope = memory.scope;
export const rememberScope = memory.rememberScope;
export const resetWorkspaceMemory = memory.reset;
export const subscribeWorkspaceMemory = memory.subscribe;

export const useStoredWorkspace = (): string | null =>
  useSyncExternalStore(memory.subscribe, storedWorkspace);
export const useStoredScope = (): ScopeChoice =>
  useSyncExternalStore(memory.subscribe, storedScope);
