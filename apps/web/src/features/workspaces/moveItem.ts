import type { ContentTable } from '@cache/core';
import { countsOf, folderOf, folderTreeCounts, moveTree, workspaceOf } from '@cache/core';
import { moveMenu } from '../../lib/workspaceMenus';
import { contextMenuAt, item, openContextMenu, type MenuItem } from '../../ui/menuStore';
import { moveItemTo } from '../folders/folderWork';
import { folderSnapshot } from '../folders/folderSnapshot';
import { getSyncEngine } from '../sync/syncInstance';
import { workspaceSnapshot } from './workspaceSnapshot';
import { openWorkspaceSheet } from './workspaceSheetStore';
import { moveToWorkspace } from './workspaceWork';

/** What an item says about where it is. */
export interface Placing {
  workspaceId?: string | null | undefined;
  folderId?: string | null | undefined;
}

/**
 * "Move to…" for a note or doc menu. It opens the workspaces with their folders where the menu
 * was, since choosing an item closes the menu it was in.
 */
export function moveItem(
  table: ContentTable,
  id: string,
  title: string,
  placing: Placing,
): MenuItem {
  return item('workspace', 'Move to…', undefined, () => {
    const at = contextMenuAt() ?? { x: 0, y: 0 };
    void open(table, id, title, placing, at);
  });
}

async function open(
  table: ContentTable,
  id: string,
  title: string,
  placing: Placing,
  at: { x: number; y: number },
): Promise<void> {
  const { all, live } = workspaceSnapshot();
  const known = folderSnapshot();
  const workspaceId = workspaceOf({ workspace_id: placing.workspaceId }, all);
  const level = folderOf(placing, known);
  const folderId = level === 'gone' ? null : level;
  const engine = await getSyncEngine().catch(() => null);
  const rows = engine ? [...(await engine.rows('notes')), ...(await engine.rows('docs'))] : [];
  const move = { table, id };
  openContextMenu(
    moveMenu(
      title,
      moveTree(live, known, { workspaceId, folderId }),
      { workspaces: countsOf(rows, all), folders: folderTreeCounts(rows, known) },
      {
        onWorkspace: (w) => void moveToWorkspace(table, id, w),
        onFolder: (f) => void moveItemTo(table, id, { folder: f.id }, f.name),
        onNewWorkspace: () => openWorkspaceSheet({ kind: 'new', move }),
        onNewFolder: () =>
          workspaceId !== null &&
          openWorkspaceSheet({
            kind: 'folder-new',
            workspace: workspaceId,
            parent: folderId,
            move,
          }),
      },
    ),
    at.x,
    at.y,
  );
}
