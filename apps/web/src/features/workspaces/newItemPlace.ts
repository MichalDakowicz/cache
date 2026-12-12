import { parseWorkspace } from '@cache/core';
import { placeOfNew, resolveCurrent } from '../../lib/workspaceView';
import { getSyncEngine } from '../sync/syncInstance';
import { storedWorkspace } from './workspaceMemory';

/**
 * What a new note or doc adds to its first write so it lands in the workspace being shown. Empty
 * while Main is not on this device yet: the server then puts it in Main.
 */
export async function newItemPlace(): Promise<{ workspace_id?: string }> {
  try {
    const rows = await (await getSyncEngine()).rows('workspaces');
    return placeOfNew(resolveCurrent(storedWorkspace(), rows.map(parseWorkspace)));
  } catch {
    return {};
  }
}
