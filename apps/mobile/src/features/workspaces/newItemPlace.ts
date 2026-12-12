import { placeOfNew, resolveCurrent } from '@cache/core';
import { workspaceSnapshot } from './workspaceSnapshot';
import { memory } from './workspaceMemory';

/**
 * What a new note adds to its first write so it lands in the workspace being shown. Read at the
 * moment of saving, not after the write is under way. Empty while Main is not on this phone yet:
 * the server then puts it in Main.
 */
export const newItemPlace = (): { workspace_id?: string } =>
  placeOfNew(resolveCurrent(memory.workspace(), workspaceSnapshot().all));
