import { saveNoteBodyOnLeave } from '@cache/core';
import { createSaverRegistry } from './saverRegistry';

/** The one saver per note for the whole page, so no older save can return over newer text. */
export const noteSavers = createSaverRegistry('note', 600, saveNoteBodyOnLeave);
