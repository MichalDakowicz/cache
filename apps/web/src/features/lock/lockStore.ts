import { useSyncExternalStore } from 'react';

export type LockState =
  | { phase: 'checking' | 'open' }
  | { phase: 'locked'; method: 'password' | 'biometric'; reask: boolean; days?: number };

let state: LockState = { phase: 'checking' };
const listeners = new Set<() => void>();

export function setLockState(next: LockState): void {
  state = next;
  listeners.forEach((l) => l());
}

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
