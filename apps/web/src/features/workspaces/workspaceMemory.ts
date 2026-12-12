import { useSyncExternalStore } from 'react';

const KEY = 'cache-workspace';

let memory: string | null = null;
const listeners = new Set<() => void>();

/** The workspace last shown on this device; kept in memory when storage refuses. */
export function storedWorkspace(): string | null {
  try {
    return localStorage.getItem(KEY) || memory;
  } catch {
    return memory;
  }
}

export function rememberWorkspace(id: string): void {
  memory = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* the choice still holds for this session */
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useStoredWorkspace = (): string | null =>
  useSyncExternalStore(subscribe, storedWorkspace);
