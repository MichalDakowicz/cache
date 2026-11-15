const listeners = new Set<() => void>();

/** Hears every full pull of notes or docs that came back from the server. Returns what removes it. */
export function onPulled(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function announcePulled(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // a listener must never stop a pull
    }
  }
}
