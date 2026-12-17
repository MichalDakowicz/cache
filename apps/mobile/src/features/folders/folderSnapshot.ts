import type { Folder } from '@cache/core';
import { onForget } from '../sync/forgetHooks';

const NONE: Folder[] = [];
let snapshot: Folder[] = NONE;

/** The folders (deleted ones too) as the screen last saw them, for actions that run outside React. */
export const folderSnapshot = (): Folder[] => snapshot;
export const publishFolders = (next: Folder[]): void => {
  snapshot = next;
};

// a copy that is gone has no folders: a reconnect must not place a note in an old one
onForget(() => publishFolders(NONE));
