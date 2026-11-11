/**
 * Work in progress that has no address of its own (a login form, a doc not saved yet) and that
 * a page reload would interrupt. Whoever opens such work holds it until it is closed.
 */
let held = 0;
const listeners = new Set<() => void>();

export const hasOpenWork = (): boolean => held > 0;

export function holdOpenWork(): () => void {
  held += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    held -= 1;
    listeners.forEach((l) => l());
  };
}

/** Called whenever some work is let go of. Returns what removes it. */
export function onOpenWorkReleased(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
