import { useEffect, useSyncExternalStore } from 'react';
import { aiModels, type ChatModelInfo } from '@cache/core';

interface Snapshot {
  reachable: boolean;
  models: ChatModelInfo[];
}

const NONE: Snapshot = { reachable: true, models: [] };
let cache: Snapshot = NONE;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const getModels = (): ChatModelInfo[] => cache.models;

/** One request at a time; a failed one keeps the list from before. */
export function refreshModels(): Promise<void> {
  inflight ??= aiModels()
    .then((next) => {
      cache = next;
    })
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
      listeners.forEach((listener) => listener());
    });
  return inflight;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The installed chat models, kept for the session and fetched again each time this mounts. */
export function useModels(offline: boolean): Snapshot {
  const snapshot = useSyncExternalStore(subscribe, () => cache);
  useEffect(() => {
    if (!offline) void refreshModels();
  }, [offline]);
  return snapshot;
}
