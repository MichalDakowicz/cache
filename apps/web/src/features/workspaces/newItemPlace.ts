import { placeOfNew, resolveCurrent } from '@cache/core';
import { workspaceSnapshot } from './workspaceSnapshot';
import { storedWorkspace } from './workspaceMemory';

/**
 * What a new note or doc adds to its first write so it lands in the workspace being shown. Read
 * at the moment of submitting, before anything is awaited, so switching workspace while the write
 * is pending cannot move it. Empty while no workspace is known: the server then uses Main.
 */
export function newItemPlace(): { workspace_id?: string } {
  const remembered = storedWorkspace();
  return placeOfNew(resolveCurrent(remembered, workspaceSnapshot().all) ?? remembered);
}
