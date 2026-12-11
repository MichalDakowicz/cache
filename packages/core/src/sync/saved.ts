import type { ContentTable } from './types';

type Heard = (table: ContentTable, id: string) => void;
const listeners = new Set<Heard>();

/** Hears every note or doc whose edit this page's engine has just sent to the server. */
export function onRowSaved(fn: Heard): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function announceSaved(table: ContentTable, id: string): void {
  for (const fn of listeners) {
    try {
      fn(table, id);
    } catch {
      // a listener must never stop a push
    }
  }
}
