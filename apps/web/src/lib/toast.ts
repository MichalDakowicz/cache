import { useSyncExternalStore } from 'react';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  seconds?: number;
  /** Shows an Undo button; called when the user takes it. */
  undo?: (() => void) | undefined;
  /** Shows a button with its own label; `undo` is this with the label "Undo". */
  action?: ToastAction | undefined;
}

export interface ToastState {
  id: number;
  text: string;
  seconds: number;
  action: ToastAction | undefined;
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
export function toast(text: string, { seconds = 3, undo, action }: ToastOptions = {}): void {
  clearTimeout(timer);
  const button = action ?? (undo ? { label: 'Undo', run: undo } : undefined);
  set({ id: (state?.id ?? 0) + 1, text, seconds, action: button, open: true });
  timer = setTimeout(() => dismissToast(), seconds * 1000);
}

/** A toast is on screen now. */
export const toastShowing = (): boolean => state?.open === true;

/**
 * Hides the toast and lets go of its action, which may hold on to what it acts on. With `only`,
 * just when that is the action on show.
 */
export function dismissToast(only?: () => void): void {
  if (only && only !== state?.action?.run) return;
  clearTimeout(timer);
  if (state?.open) {
    const action = state.action && { label: state.action.label, run: () => undefined };
    set({ ...state, action, open: false });
  }
}

/** Runs the toast's button action and hides it. */
export function undoToast(): void {
  const run = state?.open ? state.action?.run : undefined;
  dismissToast();
  run?.();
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
