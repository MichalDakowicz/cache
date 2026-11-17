/** A tiny observable value for state that lives outside any screen. */
interface Observable<T> {
  get: () => T;
  subscribe: (listener: () => void) => () => void;
}

function observable<T>(initial: T): Observable<T> & { set: (next: T) => void } {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const NONE: ReadonlySet<string> = new Set();

/** Conflicts whose "Keep both changes" or "Keep selected" is inside its Undo window. */
export function createMerging() {
  const state = observable<ReadonlySet<string>>(NONE);
  return {
    get: state.get,
    subscribe: state.subscribe,
    start: (key: string): void => state.set(new Set(state.get()).add(key)),
    stop: (key: string): void => {
      if (!state.get().has(key)) return;
      const next = new Set(state.get());
      next.delete(key);
      state.set(next);
    },
  };
}

/**
 * The change sides each open conflict has toggled away from where its boxes start (see
 * `sideKey`), for the app session: they survive Undo, which brings the split back as it was. A
 * key names its lines, so when the text changes underneath, a pick that no longer matches is
 * dropped rather than landing on another line.
 */
export function createPicks() {
  const state = observable(new Map<string, ReadonlySet<string>>());
  return {
    subscribe: state.subscribe,
    get: (key: string): ReadonlySet<string> => state.get().get(key) ?? NONE,
    set: (key: string, picks: ReadonlySet<string>): void =>
      state.set(new Map(state.get()).set(key, picks)),
    clear: (key: string): void => {
      if (!state.get().has(key)) return;
      const next = new Map(state.get());
      next.delete(key);
      state.set(next);
    },
  };
}
