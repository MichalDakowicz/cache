import { createConflictList } from '@cache/core';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from '../sync/syncInstance';

const list = createConflictList({
  engine: getSyncEngine,
  gone: isLocalCopyGone,
  onCopyChange: subscribeLocalCopy,
});

export const subscribeConflicts = list.subscribe;
export const getConflicts = list.get;
