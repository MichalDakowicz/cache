import { useSyncExternalStore } from 'react';
import { clearAppLocked } from './appLocked';

export type LockState =
  | { phase: 'checking' | 'open' }
  /** The session ended (expired, revoked, signed out elsewhere): the app waits behind Connect. */
  | { phase: 'signed-out' }
  | {
      phase: 'locked';
      method: 'password' | 'biometric';
      reask: boolean;
      days?: number;
      idle?: number;
    };

let state: LockState = { phase: 'checking' };
const listeners = new Set<() => void>();

const leaveOpen = new Set<() => void>();

/** Runs synchronously whenever the lock phase moves away from 'open' (returns the unsubscribe). */
export function onLeaveOpen(callback: () => void): () => void {
  leaveOpen.add(callback);
  return () => {
    leaveOpen.delete(callback);
  };
}

const enterOpen = new Set<() => void>();

/** Runs synchronously whenever the lock phase moves into 'open' from any other phase. */
export function onEnterOpen(callback: () => void): () => void {
  enterOpen.add(callback);
  return () => {
    enterOpen.delete(callback);
  };
}

const signedOut = new Set<() => void>();

/** Runs synchronously on ENTERING 'signed-out' from any phase, not only from 'open'. */
export function onSignedOut(callback: () => void): () => void {
  signedOut.add(callback);
  return () => {
    signedOut.delete(callback);
  };
}

export function setLockState(next: LockState): void {
  const was = state.phase;
  state = next;
  if (was === 'open' && next.phase !== 'open') leaveOpen.forEach((cb) => cb());
  if (was !== 'signed-out' && next.phase === 'signed-out') {
    // whoever signs in next starts open; a kept lock belongs to the session that ended
    clearAppLocked(localStorage);
    signedOut.forEach((cb) => cb());
  }
  if (was !== 'open' && next.phase === 'open') enterOpen.forEach((cb) => cb());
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
