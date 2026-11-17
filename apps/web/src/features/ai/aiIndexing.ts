import { aiWarm, createAiIndexing } from '@cache/core';
import { lockState, onEnterOpen, onLeaveOpen } from '../lock/lockStore';
import { readRow } from '../sync/writes';
import { setIndexing } from './indexingState';
import { createWarmer } from './warm';

const ready = (): boolean => lockState().phase === 'open' && navigator.onLine;

/** Loads the search model on the server ahead of the first Ctrl K search. */
export const warmSearch = createWarmer(() => aiWarm(), ready);

/** One loop per browser: another tab already running it makes this a no-op. */
const indexing = createAiIndexing({
  ready,
  isOpen: () => lockState().phase === 'open',
  // Looked up at call time: writes → syncInstance → syncWiring → this module is an import cycle.
  readRow: (table, id) => readRow(table, id),
  onEnterOpen,
  onLeaveOpen,
  onWake: (callback) => {
    window.addEventListener('online', callback);
    return () => window.removeEventListener('online', callback);
  },
  locks: typeof navigator === 'undefined' ? undefined : navigator.locks,
  setIndexing,
});

export const startCatchup = indexing.startCatchup;
export const startAiIndexing = indexing.start;
