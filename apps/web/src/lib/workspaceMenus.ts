import type { Workspace } from '@cache/core';
import { item, type MenuItem } from '../ui/menuStore';

const SEPARATOR: MenuItem = { kind: 'separator' };

/** The menu a switcher row opens: Main can be renamed, never deleted. */
export function workspaceMenu(
  w: Workspace,
  onRename: () => void,
  onDelete: () => void,
): MenuItem[] {
  return [
    { kind: 'head', text: w.name || 'Workspace' },
    item('edit', 'Rename', 'F2', onRename),
    ...(w.isMain ? [] : [SEPARATOR, item('trash', 'Delete…', 'Del', onDelete, true)]),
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
    { kind: 'head', text: `Move “${title}” to` },
    ...live
      .filter((w) => w.id !== placeId)
      .map((w) => item('workspace', w.name, undefined, () => onPick(w))),
    SEPARATOR,
    item('plus', 'New workspace…', undefined, onNew),
  ];
}
