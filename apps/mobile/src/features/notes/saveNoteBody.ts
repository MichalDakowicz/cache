import { createSaveNoteBody } from '@cache/core';
import { readRow, updateRow } from '../sync/writes';

/** A note's text, saved the one way every note save goes (see `createSaveNoteBody`). */
export const saveNoteBody = createSaveNoteBody({ readRow, updateRow });
