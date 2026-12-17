import type { Folder } from '@cache/core';
import { item, type MenuItem } from '../ui/menuStore';

/** The menu a folder pill opens; an empty name reads "Folder". */
export function folderMenu(
  f: Pick<Folder, 'name'>,
  onRename: () => void,
  onDelete: () => void,
): MenuItem[] {
  return [
    { kind: 'head', text: f.name || 'Folder' },
    item('edit', 'Rename', 'F2', onRename),
    { kind: 'separator' },
    item('trash', 'Delete…', 'Del', onDelete, true),
  ];
}
