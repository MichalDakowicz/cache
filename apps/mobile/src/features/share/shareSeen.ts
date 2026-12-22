import { createStore, type Store } from '../../lib/store';
import type { LockState } from '../../lib/lockDecision';
import type { SessionState } from '../connect/sessionStore';

/**
 * Whether the card may be seen: a share window is up, signed in and not locked. A card whose window
 * was left behind the lock must not wake when Cache itself opens: its pictures can't be read then.
 */
export function createShareSeen(session: Store<SessionState>, lock: Store<{ state: LockState }>) {
  // counted: an old window can be destroyed after the next is up
  const windows = createStore({ up: 0 });
  const move = (by: number) => windows.set({ up: windows.get().up + by });
  return {
    seen: () =>
      windows.get().up > 0 &&
      session.get().status === 'connected' &&
      lock.get().state.phase === 'open',
    watch(changed: () => void): void {
      windows.subscribe(changed);
      session.subscribe(changed);
      lock.subscribe(changed);
    },
    /** A share window is up; returns what to run once it is gone. */
    windowUp(): () => void {
      move(1);
      return () => move(-1);
    },
  };
}
