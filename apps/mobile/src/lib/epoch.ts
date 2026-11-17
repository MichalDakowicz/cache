/**
 * Whether this phone's copy has been forgotten and not yet started again. Writes made in between
 * are refused (not queued onto a copy that is gone); `generation` tells a cleanup from before the
 * wipe that it is no longer the current run.
 */
export interface Epoch {
  forget: () => void;
  start: () => void;
  forgotten: () => boolean;
  generation: () => number;
}

export function createEpoch(): Epoch {
  let gone = false;
  let run = 0;
  return {
    forget: () => {
      gone = true;
      run += 1;
    },
    start: () => {
      gone = false;
    },
    forgotten: () => gone,
    generation: () => run,
  };
}
