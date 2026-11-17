import {
  clearAppLocked,
  localOpenDays,
  localPasswordAt,
  openGate,
  type OpenGate,
} from '@cache/core';
import { createStore, useStore } from '../../lib/store';
import type { LockState } from '../../lib/lockDecision';
import { releaseFocus } from '../../native/focus';
import { keyValue } from '../../native/storage';
import { currentPolicy } from '../device/deviceState';

export const lockStore = createStore<{ state: LockState }>({ state: { phase: 'checking' } });

export const lockState = (): LockState => lockStore.get().state;

/** Only an open Cache takes what is typed, pressed or said: a lock leaves the hidden screens alone. */
export const isOpen = (): boolean => lockState().phase === 'open';
export const useIsOpen = (): boolean => useStore(lockStore).state.phase === 'open';

const enterOpen = new Set<() => void>();
const leaveOpen = new Set<() => void>();

/** Runs synchronously whenever the lock phase moves into 'open' from any other phase. */
export function onEnterOpen(callback: () => void): () => void {
  enterOpen.add(callback);
  return () => void enterOpen.delete(callback);
}

/** Runs synchronously whenever the lock phase moves away from 'open'. */
export function onLeaveOpen(callback: () => void): () => void {
  leaveOpen.add(callback);
  return () => void leaveOpen.delete(callback);
}

export function setLockState(state: LockState): void {
  const was = lockState().phase;
  if (state.phase === 'open') clearAppLocked(keyValue);
  // a field that kept the focus would still take the keyboard's text behind the lock
  else if (was === 'open') releaseFocus();
  lockStore.set({ state });
  if (was === 'open' && state.phase !== 'open') runAll(leaveOpen);
  if (was !== 'open' && state.phase === 'open') runAll(enterOpen);
}

/** One callback throwing must not skip the others: a lock that left a listener behind is a leak. */
function runAll(callbacks: Set<() => void>): void {
  for (const cb of callbacks) {
    try {
      cb();
    } catch {
      // the rest still run
    }
  }
}

/** What Cache asks for right now, from this phone's own policy and records. */
export const currentGate = (now = Date.now()): OpenGate =>
  openGate({
    policy: currentPolicy(),
    lastPasswordAt: localPasswordAt(keyValue),
    openDays: localOpenDays(keyValue),
    now,
  });

/** The password has come due: only the password will open Cache, whatever else just happened. */
export const passwordDue = (now = Date.now()): boolean => {
  const gate = currentGate(now);
  return gate.locked && gate.reask;
};
