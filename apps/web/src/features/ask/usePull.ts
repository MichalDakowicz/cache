import { useEffect, useRef, useSyncExternalStore } from 'react';
import { pullStream } from '@cache/core';
import { refreshModels } from './useModels';

export type PullView = { t: 'pulling'; name: string; pct: number } | { t: 'failed'; name: string };

/** How long the failure line shows before the row offers a pull again. */
export const FAILED_MS = 4000;

let view: PullView | null = null;
const listeners = new Set<() => void>();
const doneHandlers = new Set<(name: string) => void>();

function set(next: PullView | null): void {
  view = next;
  listeners.forEach((listener) => listener());
}

function fail(name: string): void {
  set({ t: 'failed', name });
  setTimeout(() => {
    if (view?.t === 'failed' && view.name === name) set(null);
  }, FAILED_MS);
}

async function run(name: string): Promise<void> {
  let done = false;
  try {
    // never aborted: the pull goes on when the popover closes
    for await (const event of pullStream(name, new AbortController().signal)) {
      if (event.t === 'progress') {
        // a pull the server carries on in a new request must not make the percentage fall back
        const before = view?.t === 'pulling' && view.name === name ? view.pct : 0;
        set({ t: 'pulling', name, pct: Math.max(before, event.pct) });
      } else if (event.t === 'done') done = true;
    }
  } catch {
    done = false;
  }
  if (!done) return fail(name);
  await refreshModels();
  set(null);
  doneHandlers.forEach((handler) => handler(name));
}

/** One pull at a time, kept at module level so it outlives the popover. */
export function startPull(name: string): void {
  if (view?.t === 'pulling') return;
  set({ t: 'pulling', name, pct: 0 });
  void run(name);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const pullView = (): PullView | null => view;

export const usePullView = (): PullView | null => useSyncExternalStore(subscribe, pullView);

export function onPullDone(handler: (name: string) => void): () => void {
  doneHandlers.add(handler);
  return () => {
    doneHandlers.delete(handler);
  };
}

/** Called when a pull finishes and the model list has been fetched again. */
export function usePullDone(onDone: (name: string) => void): void {
  const latest = useRef(onDone);
  latest.current = onDone;
  useEffect(() => onPullDone((name) => latest.current(name)), []);
}

/** For tests. */
export function resetPull(): void {
  view = null;
  doneHandlers.clear();
}
