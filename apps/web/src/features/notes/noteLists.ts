import type { Note } from '@cache/core';

/** Everything the actions, menus and the sheet look notes up in: the notes and the open section's. */
export const mergeLists = (main: Note[], side: Note[]): Note[] => [...main, ...side];
