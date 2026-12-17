import type { DeleteContents } from '../workspaces/model';

export const deleteTitle = (name: string): string =>
  name ? `Delete “${name}”?` : 'Delete this folder?';

/** `folders`: the folders below it that are not deleted. */
export const deleteSub = (items: number, folders: number): string => {
  const subfolders = `${folders} folder${folders > 1 ? 's' : ''}`;
  if (items === 0) {
    return `${folders === 1 ? '1 folder is' : `${subfolders} are`} in it. What should happen to them?`;
  }
  const inside = items === 1 ? '1 note or doc is in it' : `${items} notes and docs are in it`;
  const below = folders === 0 ? '' : ` and its ${subfolders}`;
  return `${inside}${below}. What should happen to them?`;
};

export const moveUpLabel = (parentName: string): string => `Move them up to ${parentName}`;

/** The toast after a delete that asked. Only the empty delete has Undo, so only that one has no number. */
export const deletedText = (contents: DeleteContents, items: number, parentName: string): string =>
  contents === 'move'
    ? `Folder deleted · ${items} moved up to ${parentName}`
    : 'Folder deleted · 30 days to undo';

export const EMPTY_DELETED = 'Folder deleted';
