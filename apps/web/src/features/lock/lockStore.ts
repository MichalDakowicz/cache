import { useSyncExternalStore } from 'react';

export type LockState =
  | { phase: 'checking' | 'open' }
  /** The session ended (expired, revoked, signed out elsewhere): the app waits behind Connect. */
  | { phase: 'signed-out' }
  | { phase: 'locked'; method: 'password' | 'biometric'; reask: boolean; days?: number };

let state: LockState = { phase: 'checking' };
const listeners = new Set<() => void>();

export function setLockState(next: LockState): void {
  state = next;
  listeners.forEach((l) => l());
}

/** Set when this tab ends its own session; it reloads, so no sign-in gate is needed. */
let leaving = false;
export const markLeaving = (): void => {
  leaving = true;
};
export const isLeaving = (): boolean => leaving;

export const lockState = (): LockState => state;

export function useLockState(): LockState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
  );
}
