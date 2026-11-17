import { createHiddenRows } from '@cache/core';

const rows = createHiddenRows();

/** Takes a row out of every list at once, for the Undo window of "Delete forever". */
export const hideRow = rows.hide;
export const showRow = rows.show;
export const hiddenRows = rows.ids;
export const subscribeHidden = rows.subscribe;
