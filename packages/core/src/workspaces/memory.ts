import type { KeyValueStore } from '../platform/keyValue';
import { parseScope, type ScopeChoice } from './scope';

const KEY = 'cache-workspace';
const FOLDER_KEY = 'cache-folder';
const SCOPE_KEY = 'cache-search-scope';

export interface WorkspaceMemory {
  workspace(): string | null;
  /** The folder last open in that workspace; null: the workspace top. */
  folder(): string | null;
  /** Showing a workspace opens its top: the folder is forgotten unless one is given. */
  remember(id: string, folder?: string | null): void;
  /** Opens a folder of the workspace in view, or its top (null). */
  rememberFolder(id: string | null): void;
  scope(): ScopeChoice;
  rememberScope(choice: ScopeChoice): void;
  /** Clears both stored keys and the in-memory copy, then tells listeners. */
  reset(): void;
  subscribe(listener: () => void): () => void;
}

/**
 * The workspace last shown and the search scope, remembered on this device. `store` is asked at
 * every call; when it refuses (full, blocked) the choice still holds for the session.
 */
export function createWorkspaceMemory(store: () => KeyValueStore): WorkspaceMemory {
  let workspace: string | null = null;
  let folder: string | null = null;
  let scope: ScopeChoice = 'this';
  const listeners = new Set<() => void>();

  const read = (key: string): string | null => {
    try {
      return store().getItem(key);
    } catch {
      return null;
    }
  };
  const tell = (): void => listeners.forEach((listener) => listener());
  const put = (key: string, value: string): void => {
    try {
      store().setItem(key, value);
    } catch {
      /* the choice still holds for this session */
    }
  };
  const write = (key: string, value: string): void => {
    put(key, value);
    tell();
  };

  const remove = (key: string): void => {
    try {
      store().removeItem(key);
    } catch {
      /* storage unavailable: the in-memory copy is still cleared */
    }
  };

  return {
    workspace: () => read(KEY) || workspace,
    folder: () => read(FOLDER_KEY) || folder,
    // the pair is stored first and told once, so nobody reads the new folder with the old workspace
    remember: (id, to = null) => {
      workspace = id;
      folder = to;
      if (to === null) remove(FOLDER_KEY);
      else put(FOLDER_KEY, to);
      write(KEY, id);
    },
    rememberFolder: (id) => {
      folder = id;
      if (id === null) {
        remove(FOLDER_KEY);
        tell();
      } else write(FOLDER_KEY, id);
    },
    scope: () => {
      const raw = read(SCOPE_KEY);
      return raw === null ? scope : parseScope(raw);
    },
    rememberScope: (choice) => {
      scope = choice;
      write(SCOPE_KEY, choice);
    },
    reset: () => {
      workspace = null;
      folder = null;
      scope = 'this';
      remove(KEY);
      remove(FOLDER_KEY);
      remove(SCOPE_KEY);
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
