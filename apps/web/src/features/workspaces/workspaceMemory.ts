import { useSyncExternalStore } from 'react';
import { parseScope, type ScopeChoice } from '../../lib/searchScope';

const KEY = 'cache-workspace';
const SCOPE_KEY = 'cache-search-scope';

let memory: string | null = null;
let scopeMemory: ScopeChoice = 'this';
const listeners = new Set<() => void>();

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* the choice still holds for this session */
  }
  listeners.forEach((listener) => listener());
}

/** The workspace last shown on this device; kept in memory when storage refuses. */
export const storedWorkspace = (): string | null => read(KEY) || memory;

export function rememberWorkspace(id: string): void {
  memory = id;
  write(KEY, id);
}

/** "This workspace" or "All" for search and Ask, remembered per device. */
export const storedScope = (): ScopeChoice => {
  const raw = read(SCOPE_KEY);
  return raw === null ? scopeMemory : parseScope(raw);
};

export function rememberScope(choice: ScopeChoice): void {
  scopeMemory = choice;
  write(SCOPE_KEY, choice);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useStoredWorkspace = (): string | null =>
  useSyncExternalStore(subscribe, storedWorkspace);
export const useStoredScope = (): ScopeChoice => useSyncExternalStore(subscribe, storedScope);
