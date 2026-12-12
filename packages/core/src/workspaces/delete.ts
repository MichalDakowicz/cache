import type { DeleteContents } from './model';

/** An empty workspace goes at once; one with notes or docs asks what happens to them. */
export const deleteNeedsAsk = (count: number): boolean => count > 0;

export const deleteTitle = (name: string): string =>
  name ? `Delete “${name}”?` : 'Delete this workspace?';

export const deleteSub = (count: number): string =>
  count === 1
    ? '1 note or doc is in it. What should happen to them?'
    : `${count} notes and docs are in it. What should happen to them?`;

/** The toast after a delete that asked. Only the empty delete has Undo, so only that one has no number. */
export const deletedText = (contents: DeleteContents, count: number, mainName: string): string =>
  contents === 'move'
    ? `Workspace deleted · ${count} moved to ${mainName}`
    : 'Workspace deleted · 30 days to undo';

export const EMPTY_DELETED = 'Workspace deleted';

export const movedText = (name: string): string => (name ? `Moved to ${name}` : 'Moved');
