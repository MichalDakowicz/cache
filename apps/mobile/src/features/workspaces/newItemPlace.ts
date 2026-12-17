import { placeOfNewItem } from '../../lib/newItemPlace';
import { folderSnapshot } from '../folders/folderSnapshot';
import { workspaceSnapshot } from './workspaceSnapshot';
import { memory } from './workspaceMemory';

/**
 * What a new note or doc adds to its first write so it lands in the workspace and folder being
 * shown. Read at the moment of saving, not after the write is under way.
 */
export const newItemPlace = (): { workspace_id?: string; folder_id?: string } =>
  placeOfNewItem(memory.workspace(), memory.folder(), workspaceSnapshot().all, folderSnapshot());
