export interface HiddenRows {
  /** Takes a row out of every list at once, for the Undo window of "Delete forever". */
  hide: (id: string) => void;
  show: (id: string) => void;
  /** Every hidden id; a new set each time it changes, so a view can compare by identity. */
  ids: () => ReadonlySet<string>;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
}

export function createHiddenRows(): HiddenRows {
  let hidden: ReadonlySet<string> = new Set();
  const listeners = new Set<() => void>();
  const set = (next: ReadonlySet<string>): void => {
    hidden = next;
    listeners.forEach((l) => l());
  };
  return {
    hide: (id) => set(new Set(hidden).add(id)),
    show(id) {
      if (!hidden.has(id)) return;
      const next = new Set(hidden);
      next.delete(id);
      set(next);
    },
    ids: () => hidden,
    clear() {
      if (hidden.size) set(new Set());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
