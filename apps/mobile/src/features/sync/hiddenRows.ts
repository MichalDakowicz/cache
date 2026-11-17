import { useSyncExternalStore } from 'react';
import { createHiddenRows } from '@cache/core';
import { onForget } from './forgetHooks';

const rows = createHiddenRows();

/** Takes a row out of every list at once, for the Undo window of "Delete forever". */
export const hideRow = rows.hide;
export const showRow = rows.show;

// the Undo window of a copy that is gone has nothing left to undo
onForget(rows.clear);

/** The ids taken out of every list right now. */
export const hiddenIds = rows.ids;

export const useHiddenRows = (): ReadonlySet<string> =>
  useSyncExternalStore(rows.subscribe, rows.ids);
