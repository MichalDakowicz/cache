import type { KeyValueStore } from '../platform/keyValue';
import { parseScope, type ScopeChoice } from './scope';

const KEY = 'cache-workspace';
const SCOPE_KEY = 'cache-search-scope';

export interface WorkspaceMemory {
  workspace(): string | null;
  remember(id: string): void;
  scope(): ScopeChoice;
  rememberScope(choice: ScopeChoice): void;
  subscribe(listener: () => void): () => void;
}

/**
 * The workspace last shown and the search scope, remembered on this device. `store` is asked at
 * every call; when it refuses (full, blocked) the choice still holds for the session.
 */
export function createWorkspaceMemory(store: () => KeyValueStore): WorkspaceMemory {
  let workspace: string | null = null;
  let scope: ScopeChoice = 'this';
  const listeners = new Set<() => void>();

  const read = (key: string): string | null => {
    try {
      return store().getItem(key);
    } catch {
      return null;
    }
  };
  const write = (key: string, value: string): void => {
    try {
      store().setItem(key, value);
    } catch {
      /* the choice still holds for this session */
    }
    listeners.forEach((listener) => listener());
  };

  return {
    workspace: () => read(KEY) || workspace,
    remember: (id) => {
      workspace = id;
      write(KEY, id);
    },
    scope: () => {
      const raw = read(SCOPE_KEY);
      return raw === null ? scope : parseScope(raw);
    },
    rememberScope: (choice) => {
      scope = choice;
      write(SCOPE_KEY, choice);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
