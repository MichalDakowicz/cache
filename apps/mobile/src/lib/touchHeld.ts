/**
 * Whether a finger is on the screen. Text must not be swapped under a finger (a selection, a
 * drag of the caret), and whoever skipped a swap is told when the last finger lifts.
 */
export function createTouchHeld() {
  let fingers = 0;
  const listeners = new Set<() => void>();
  const set = (next: number) => {
    const before = fingers > 0;
    fingers = Math.max(0, next);
    if (before !== fingers > 0) listeners.forEach((l) => l());
  };
  return {
    held: (): boolean => fingers > 0,
    /** The fingers now down, as a touch event reports them (it counts all of them). */
    down: (count: number): void => set(Math.max(fingers, count)),
    up: (count: number): void => set(count),
    /** A cancelled gesture or an app sent away loses its release: nothing is held any more. */
    clear: (): void => set(0),
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
