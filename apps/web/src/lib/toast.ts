import { useSyncExternalStore } from 'react';

export interface ToastOptions {
  seconds?: number;
  /** Shows an Undo button; called when the user takes it. */
  undo?: (() => void) | undefined;
}

export interface ToastState {
  id: number;
  text: string;
  seconds: number;
  undo: (() => void) | undefined;
  open: boolean;
}

let state: ToastState | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: ToastState | null): void {
  state = next;
  listeners.forEach((listener) => listener());
}

/** One toast at a time, always in the same place. A new one replaces the old. */
export function toast(text: string, { seconds = 3, undo }: ToastOptions = {}): void {
  clearTimeout(timer);
  set({ id: (state?.id ?? 0) + 1, text, seconds, undo, open: true });
  timer = setTimeout(dismissToast, seconds * 1000);
}

export function dismissToast(): void {
  clearTimeout(timer);
  if (state?.open) set({ ...state, open: false });
}

/** Runs the toast's undo and hides it. */
export function undoToast(): void {
  const undo = state?.open ? state.undo : undefined;
  dismissToast();
  undo?.();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useToast(): ToastState | null {
  return useSyncExternalStore(subscribe, () => state);
}
