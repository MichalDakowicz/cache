import { clearAiLocal } from '@cache/core';
import { forgetAbouts } from './askActions';
import { dropAllRuns } from './askRuns';

/** Leaving a device: kept questions and the save choice go, and no answer keeps running in memory. */
export function wipeAiLocal(): void {
  dropAllRuns();
  forgetAbouts();
  clearAiLocal();
}
