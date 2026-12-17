import type { ContentTable, Doc, Note } from '@cache/core';
import { moveItem } from '../workspaces/workspaceActions';
import { fail, folderWork } from './folderWork';

/** "New folder…" in a Move list: made at the item's level, the item goes in, the view stays. */
export async function createFolderAndMove(
  workspace: string,
  parent: string | null,
  name: string,
  table: ContentTable,
  item: Pick<Note | Doc, 'id' | 'workspaceId' | 'folderId'>,
): Promise<void> {
  try {
    const made = await folderWork.create(workspace, parent, name.trim());
    await moveItem(table, item, { folder: made.id }, made.name);
  } catch (e) {
    fail(e);
  }
}
