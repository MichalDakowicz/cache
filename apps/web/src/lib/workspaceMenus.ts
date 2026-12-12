import { canDelete, moveHead, moveTargets, workspaceHead, type Workspace } from '@cache/core';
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

/** Where an item can go: every other workspace, then a new one. */
export function moveMenu(
  title: string,
  live: Workspace[],
  placeId: string | null,
  onPick: (w: Workspace) => void,
  onNew: () => void,
): MenuItem[] {
  return [
    { kind: 'head', text: moveHead(title) },
    ...moveTargets(live, placeId).map((w) => item('workspace', w.name, undefined, () => onPick(w))),
    SEPARATOR,
    item('plus', 'New workspace…', undefined, onNew),
  ];
}
