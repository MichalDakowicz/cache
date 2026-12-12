import type { ContentTable } from '@cache/core';
import { workspaceOf } from '@cache/core';
import { moveMenu } from '../../lib/workspaceMenus';
import { contextMenuAt, item, openContextMenu, type MenuItem } from '../../ui/menuStore';
import { workspaceSnapshot } from './workspaceSnapshot';
import { openWorkspaceSheet } from './workspaceSheetStore';
import { moveToWorkspace } from './workspaceWork';

/**
 * "Move to workspace…" for a note or doc menu. It opens the list of workspaces where the menu
 * was, since choosing an item closes the menu it was in.
 */
export function moveItem(
  table: ContentTable,
  id: string,
  title: string,
  workspaceId: string | null | undefined,
): MenuItem {
  return item('workspace', 'Move to workspace…', undefined, () => {
    const { all, live } = workspaceSnapshot();
    const at = contextMenuAt() ?? { x: 0, y: 0 };
    openContextMenu(
      moveMenu(
        title,
        live,
        workspaceOf({ workspace_id: workspaceId }, all),
        (w) => void moveToWorkspace(table, id, w),
        () => openWorkspaceSheet({ kind: 'new', move: { table, id } }),
      ),
      at.x,
      at.y,
    );
  });
}
