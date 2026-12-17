import type { Folder } from '@cache/core';

const NONE: Folder[] = [];
let snapshot: Folder[] = NONE;

/** The folders (deleted ones too) as the screen last saw them, for menus and actions built outside React. */
export const folderSnapshot = (): Folder[] => snapshot;
export const publishFolders = (next: Folder[]): void => {
  snapshot = next;
};
export const resetFolderSnapshot = (): void => {
  snapshot = NONE;
};
