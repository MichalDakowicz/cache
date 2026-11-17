import {
  clearAppLocked,
  localOpenDays,
  localPasswordAt,
  openGate,
  type OpenGate,
} from '@cache/core';
import { createStore } from '../../lib/store';
import type { LockState } from '../../lib/lockDecision';
import { keyValue } from '../../native/storage';
import { currentPolicy } from '../device/deviceState';

export const lockStore = createStore<{ state: LockState }>({ state: { phase: 'checking' } });

export const lockState = (): LockState => lockStore.get().state;

export function setLockState(state: LockState): void {
  if (state.phase === 'open') clearAppLocked(keyValue);
  lockStore.set({ state });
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
