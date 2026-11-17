export { createAiIndexing } from './indexing';
export type { IndexingDeps } from './indexing';
export { INDEX_LOCK, indexLockHeld, runCatchup, withIndexLock } from './catchupLoop';
export type { CatchupStep, LockManagerLike, LockQueryLike } from './catchupLoop';
export { EMBED_DELAY_MS } from './embedScheduler';
