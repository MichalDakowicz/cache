import { createLocalWrites } from '@cache/core';
import { getSyncEngine } from './syncInstance';

export type { Base } from '@cache/core';

/** The writes every note and doc change goes through (see `createLocalWrites`). */
export const { createRow, updateRow, removeRow, readRow } = createLocalWrites(getSyncEngine);
