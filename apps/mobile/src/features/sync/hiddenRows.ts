import { createStore, useStore } from '../../lib/store';

const hidden = createStore<{ ids: ReadonlySet<string> }>({ ids: new Set() });

/** Takes a row out of every list at once, for the Undo window of "Delete forever". */
export const hideRow = (id: string): void => hidden.set({ ids: new Set(hidden.get().ids).add(id) });

export function showRow(id: string): void {
  const { ids } = hidden.get();
  if (!ids.has(id)) return;
  const next = new Set(ids);
  next.delete(id);
  hidden.set({ ids: next });
}

export const useHiddenRows = (): ReadonlySet<string> => useStore(hidden).ids;
