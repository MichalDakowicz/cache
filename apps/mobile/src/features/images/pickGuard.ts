import { deleteCacheFile } from '../../native/cacheDir';
import { onForget } from '../sync/forgetHooks';
export { isPicking, whilePicking } from './pickState';
import { isOpen, onEnterOpen } from '../lock/lockStore';

/** Each wait's stop, with the picked files it holds. */
const waiting = new Map<() => void, readonly string[]>();
onForget(() => {
  waiting.forEach((files, stop) => {
    stop();
    files.forEach(deleteCacheFile);
  });
  waiting.clear();
});

/**
 * Runs `fn` now when Cache is open, otherwise once it opens: a lock that fell while the camera was
 * open keeps what was taken until the owner unlocks. Signing out drops it, and deletes `files`
 * (the picked pictures it would have used).
 */
export function whenOpen(fn: () => void, files: readonly string[] = []): void {
  if (isOpen()) return fn();
  const stop = onEnterOpen(() => {
    stop();
    waiting.delete(stop);
    fn();
  });
  waiting.set(stop, files);
}
