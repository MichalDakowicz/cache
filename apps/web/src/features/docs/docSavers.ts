import { saveDocBodyOnLeave } from '@cache/core';
import { createSaverRegistry } from '../notes/saverRegistry';

/** The one saver per saved doc for the whole page, so no older save can return over newer text. */
export const docSavers = createSaverRegistry('doc', 600, saveDocBodyOnLeave);
