import { createWorkspaceMemory, type KeyValueStore, type WorkspaceMemory } from '@cache/core';

export interface ResettableMemory extends WorkspaceMemory {
  /** Forgets what was kept in memory too, so the next read starts at "This workspace" / Main. */
  reset(): void;
}

/**
 * The workspace memory with a way to start over. The shared one also holds the last choice in
 * memory (for a store that refuses writes), which a wipe of the store alone would not clear.
 * Listeners stay subscribed across a reset and are told once.
 */
export function createResettableMemory(store: () => KeyValueStore): ResettableMemory {
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  const fresh = () => {
    const made = createWorkspaceMemory(store);
    return { made, stop: made.subscribe(tell) };
  };
  let inner = fresh();
  return {
    workspace: () => inner.made.workspace(),
    remember: (id) => inner.made.remember(id),
    scope: () => inner.made.scope(),
    rememberScope: (choice) => inner.made.rememberScope(choice),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    reset: () => {
      inner.stop();
      inner = fresh();
      tell();
    },
  };
}
