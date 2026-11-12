import { clearAiLocal } from '@cache/core';
import { dropAllRuns } from './askRuns';

/** Leaving a device: kept questions and the save choice go, and no answer keeps running in memory. */
export function wipeAiLocal(): void {
  dropAllRuns();
  clearAiLocal();
}
