const hooks = new Set<() => void>();

/** Runs when this phone's copy is forgotten (removed, disconnected): what a module held about it goes. */
export function onForget(fn: () => void): () => void {
  hooks.add(fn);
  return () => {
    hooks.delete(fn);
  };
}

export function runForgetHooks(): void {
  for (const fn of hooks) {
    try {
      fn();
    } catch {
      // one module failing to reset must not leave the others holding the old copy
    }
  }
}
