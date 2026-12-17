import {
  canDelete,
  flattenTree,
  moveHead,
  workspaceHead,
  type Folder,
  type Workspace,
  type WorkspaceNode,
} from '@cache/core';
import { item, type MenuItem } from '../ui/menuStore';

const SEPARATOR: MenuItem = { kind: 'separator' };

/** The menu a switcher row opens: Main can be renamed, never deleted. */
export function workspaceMenu(
  w: Workspace,
  onRename: () => void,
  onDelete: () => void,
): MenuItem[] {
  return [
    { kind: 'head', text: workspaceHead(w) },
    item('edit', 'Rename', 'F2', onRename),
    ...(canDelete(w) ? [SEPARATOR, item('trash', 'Delete…', 'Del', onDelete, true)] : []),
  ];
}

export interface MoveHandlers {
  onWorkspace: (w: Workspace) => void;
  onFolder: (f: Folder, w: Workspace) => void;
  onNewWorkspace: () => void;
  onNewFolder: () => void;
}

/**
 * Where an item can go: every workspace with its folders nested under it, the item's own place
 * dimmed, then a new workspace and a new folder.
 */
export function moveMenu(
  title: string,
  tree: WorkspaceNode[],
  counts: { workspaces: Map<string, number>; folders: Map<string, number> },
  on: MoveHandlers,
): MenuItem[] {
  const rows = flattenTree(tree).map((row): MenuItem => {
    if (row.kind === 'workspace') {
      const { workspace, here } = row.node;
      return {
        kind: 'item',
        icon: 'workspace',
        label: workspace.name,
        onSelect: () => on.onWorkspace(workspace),
        count: counts.workspaces.get(workspace.id) ?? 0,
        current: here,
      };
    }
    const { folder, here, depth } = row.node;
    return {
      kind: 'item',
      icon: 'folder',
      label: folder.name,
      onSelect: () => on.onFolder(folder, row.workspace),
      level: depth,
      count: counts.folders.get(folder.id) ?? 0,
      current: here,
    };
  });
  return [
    { kind: 'head', text: moveHead(title) },
    ...rows,
    SEPARATOR,
    item('plus', 'New workspace…', undefined, on.onNewWorkspace),
    item('folder', 'New folder…', undefined, on.onNewFolder),
  ];
}
