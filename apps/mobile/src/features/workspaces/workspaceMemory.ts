import { useSyncExternalStore } from 'react';
import type { ScopeChoice } from '@cache/core';
import { createResettableMemory } from '../../lib/resettableMemory';
import { keyValue } from '../../native/storage';
import { onForget } from '../sync/forgetHooks';

/** The workspace last shown and the search scope, remembered on this phone. */
export const memory = createResettableMemory(() => keyValue);

// disconnecting wipes the store; what the memory kept in itself goes too
onForget(memory.reset);

export const useStoredWorkspace = (): string | null =>
  useSyncExternalStore(memory.subscribe, memory.workspace);
export const useStoredScope = (): ScopeChoice =>
  useSyncExternalStore(memory.subscribe, memory.scope);

/** The folder last open in the workspace shown; null is the workspace top. */
export const useStoredFolder = (): string | null =>
  useSyncExternalStore(memory.subscribe, memory.folder);
