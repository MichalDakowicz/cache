import type { ContentTable, ServerRow, Target } from '@cache/core';
import {
  countsOf,
  folderOf,
  folderTreeCounts,
  liveWorkspaces,
  moveTree,
  parseFolder,
  parseWorkspace,
  workspaceOf,
} from '@cache/core';
import { moveMenu } from '../../lib/workspaceMenus';
import { contextMenuAt, item, openContextMenu, type MenuItem } from '../../ui/menuStore';
import { moveItemTo } from '../folders/folderWork';
import { getSyncEngine } from '../sync/syncInstance';
import { openWorkspaceSheet } from './workspaceSheetStore';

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

/** The copy as it is now: a destination another device deleted meanwhile is no longer one. */
async function read() {
  const engine = await getSyncEngine().catch(() => null);
  const rows = async (table: 'workspaces' | 'folders' | 'notes' | 'docs'): Promise<ServerRow[]> =>
    engine ? await engine.rows(table).catch(() => []) : [];
  return { rows };
}

async function stillThere(to: Target): Promise<boolean> {
  const { rows } = await read();
  return 'folder' in to
    ? (await rows('folders')).some((r) => r.id === to.folder && parseFolder(r).deletedAt === null)
    : liveWorkspaces(await rows('workspaces')).some((w) => w.id === to.workspace);
}

async function open(
  table: ContentTable,
  id: string,
  title: string,
  placing: Placing,
  at: { x: number; y: number },
): Promise<void> {
  const { rows } = await read();
  const workspaceRows = await rows('workspaces');
  const all = workspaceRows.map(parseWorkspace);
  const known = (await rows('folders')).map(parseFolder);
  const content = [...(await rows('notes')), ...(await rows('docs'))];
  const workspaceId = workspaceOf({ workspace_id: placing.workspaceId }, all);
  const level = folderOf(placing, known);
  const folderId = level === 'gone' ? null : level;
  const move = { table, id };
  // a pick is checked again against the copy: a deleted place would take the item with it
  const go = async (to: Target, name: string) => {
    if (await stillThere(to)) return moveItemTo(table, id, to, name);
    await open(table, id, title, placing, at);
  };
  openContextMenu(
    moveMenu(
      title,
      moveTree(liveWorkspaces(workspaceRows), known, { workspaceId, folderId }),
      { workspaces: countsOf(content, all), folders: folderTreeCounts(content, known) },
      {
        onWorkspace: (w) => void go({ workspace: w.id }, w.name),
        onFolder: (f) => void go({ folder: f.id }, f.name),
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
