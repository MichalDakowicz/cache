let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function set(next: Set<string>): void {
  hidden = next;
  listeners.forEach((l) => l());
}

/** Takes a row out of every list at once, for the Undo window of "Delete forever". */
export const hideRow = (id: string): void => set(new Set(hidden).add(id));

export function showRow(id: string): void {
  if (!hidden.has(id)) return;
  const next = new Set(hidden);
  next.delete(id);
  set(next);
}

export const hiddenRows = (): ReadonlySet<string> => hidden;

export function subscribeHidden(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
