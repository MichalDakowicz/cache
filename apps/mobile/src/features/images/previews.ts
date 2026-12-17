import { useSyncExternalStore } from 'react';

const uris = new Map<string, string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

/** A picture that is not stored yet (picked into the capture bar) shows from its own file. */
export function stagePreview(id: string, uri: string): void {
  uris.set(id, uri);
  changed();
}

export function dropPreview(id: string): void {
  if (uris.delete(id)) changed();
}

export const hasPreview = (id: string): boolean => uris.has(id);

export function usePreview(id: string): string | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => uris.get(id) ?? null,
  );
}
