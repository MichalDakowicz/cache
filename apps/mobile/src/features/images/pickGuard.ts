import { onForget } from '../sync/forgetHooks';
export { isPicking, whilePicking } from './pickState';
import { isOpen, onEnterOpen } from '../lock/lockStore';

const waiting = new Set<() => void>();
onForget(() => {
  waiting.forEach((stop) => stop());
  waiting.clear();
});

/**
 * Runs `fn` now when Cache is open, otherwise once it opens: a lock that fell while the camera was
 * open keeps what was taken until the owner unlocks. Signing out drops it.
 */
export function whenOpen(fn: () => void): void {
  if (isOpen()) return fn();
  const stop = onEnterOpen(() => {
    stop();
    waiting.delete(stop);
    fn();
  });
  waiting.add(stop);
}
